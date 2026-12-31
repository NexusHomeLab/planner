import { expect, test, type Page } from '@playwright/test';
import { addDays, localDay } from '../src/lib/day.ts';
import { formatWeekday } from '../src/lib/format.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { findLogin, setTimeZone } from '../src/lib/server/db/user.ts';
import { addPerson, addTrackers, databasePath, logIn } from './person.ts';

/** The second is exactly 24 hours ahead, so moving there is like waiting until tomorrow. */
const [before, after] = ['Pacific/Honolulu', 'Pacific/Kiritimati'];

const common = { unit: '', dueDay: null, missingIsZero: false };

/** Someone who's looking at Today, and a way to let midnight pass for them. */
async function start(page: Page) {
	const username = addPerson(before);
	addTrackers(username, [
		{ ...common, name: 'Water', unit: 'glasses', rule: 'at_least', period: 'day', amount: 8 },
		{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 },
		{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'day', amount: 5 }
	]);
	await logIn(page, username);
	const day = localDay(new Date(), before);
	await expect(heading(page)).toHaveText(formatWeekday(day));
	const passMidnight = () => {
		using db = openDatabase(databasePath);
		setTimeZone(db, findLogin(db, username)!.id, after, addDays(day, 1));
	};
	return { day, nextDay: addDays(day, 1), passMidnight };
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 });
const total = (page: Page, name: string) => page.getByLabel(`Total for ${name}`, { exact: true });
const status = (page: Page) => page.getByRole('status');

const saves: [what: string, save: (page: Page) => Promise<void>, message: string][] = [
	[
		'an amount',
		async (page) => {
			await total(page, 'Water').fill('5');
			await page.getByRole('button', { name: 'Save total for Water' }).click();
		},
		'Water: 5 glasses'
	],
	[
		'a habit',
		(page) => page.getByRole('button', { name: 'Mark done: Stretch' }).click(),
		'Stretch: done'
	],
	[
		'a budget',
		async (page) => {
			await total(page, 'Snacks').fill('2');
			await page.getByRole('button', { name: 'Save total for Snacks' }).click();
		},
		'Snacks: $2'
	],
	[
		'a mood',
		async (page) => {
			await page.locator('.moods').getByText('7', { exact: true }).click();
			await page.getByRole('button', { name: 'Save mood' }).click();
		},
		'Mood saved.'
	]
];

for (const [what, save, message] of saves) {
	test(`after saving ${what} today, the page shows the new day once it comes`, async ({ page }) => {
		const { nextDay, passMidnight } = await start(page);
		await save(page);
		await expect(status(page)).toContainText(message);
		await expect(page).toHaveURL('/');
		passMidnight();
		await page.reload();
		await expect(heading(page)).toHaveText(formatWeekday(nextDay));
		await expect(total(page, 'Water')).toHaveValue('');
	});
}

test('what was filled in before midnight is saved on the day that was shown', async ({ page }) => {
	const { day, nextDay, passMidnight } = await start(page);
	await total(page, 'Water').fill('5');
	passMidnight();
	await total(page, 'Water').press('Enter');
	await expect(status(page)).toContainText('Water: 5 glasses');
	await expect(heading(page)).toHaveText(formatWeekday(nextDay));
	await expect(total(page, 'Water')).toHaveValue('');
	await page.goto(`/?day=${day}`);
	await expect(total(page, 'Water')).toHaveValue('5');
});

test('undo after midnight changes the day before, and the page stays on today', async ({
	page
}) => {
	const { day, nextDay, passMidnight } = await start(page);
	await total(page, 'Water').fill('5');
	passMidnight();
	await total(page, 'Water').press('Enter');
	await expect(heading(page)).toHaveText(formatWeekday(nextDay));
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(status(page)).toHaveText('Undone.');
	await expect(page).toHaveURL('/');
	await expect(heading(page)).toHaveText(formatWeekday(nextDay));
	await page.goto(`/?day=${day}`);
	await expect(total(page, 'Water')).toHaveValue('');
});

test('saving and undoing on a past day stays on that day', async ({ page }) => {
	const { day } = await start(page);
	const past = addDays(day, -1);
	await page.goto(`/?day=${past}`);
	await total(page, 'Water').fill('5');
	await total(page, 'Water').press('Enter');
	await expect(status(page)).toContainText('Water: 5 glasses');
	await expect(page).toHaveURL(`/?day=${past}`);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(status(page)).toHaveText('Undone.');
	await expect(page).toHaveURL(`/?day=${past}`);
	await expect(heading(page)).toHaveText(formatWeekday(past));
});

test('a form for a day that hasn’t come is refused', async ({ page, baseURL }) => {
	await start(page);
	const tracker = await page.locator('input[name=tracker]').first().inputValue();
	for (const action of ['set', 'undo', 'setMood', 'removeMood', 'finishStep', 'reopenStep']) {
		const response = await page.request.post(`/?/${action}`, {
			form: { day: '2999-01-01', tracker, amount: 1, mood: 3, step: 1, before: '', after: 1 },
			headers: { origin: baseURL! }
		});
		expect(response.status(), action).toBe(404);
	}
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the address names no day after saving today, and does on a past day', async ({ page }) => {
		const { day, nextDay, passMidnight } = await start(page);
		await total(page, 'Water').fill('5');
		await page.getByRole('button', { name: 'Save total for Water' }).click();
		await expect(total(page, 'Water')).toHaveValue('5');
		expect(new URL(page.url()).searchParams.has('day')).toBe(false);
		// Opening the address again, which isn't the same as sending the form again.
		const address = page.url();
		passMidnight();
		await page.goto('about:blank');
		await page.goto(address);
		await expect(heading(page)).toHaveText(formatWeekday(nextDay));

		await page.goto(`/?day=${day}`);
		await total(page, 'Water').fill('6');
		await page.getByRole('button', { name: 'Save total for Water' }).click();
		await expect(heading(page)).toHaveText(formatWeekday(day));
		await expect(total(page, 'Water')).toHaveValue('6');
	});
});
