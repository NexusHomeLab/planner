import { expect, test } from '@playwright/test';
import { addDays } from '../src/lib/day.ts';
import { listMoods, setMood } from '../src/lib/server/db/mood.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import {
	addEntries,
	addMoods,
	addPerson,
	addTrackers,
	databasePath,
	hasStarted,
	logIn
} from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const yesterday = addDays(today, -1);
const common = { unit: '', period: 'day', dueDay: null, missingIsZero: false } as const;

function addSomeone() {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Read', unit: 'pages', rule: 'at_least', amount: 10 },
		{ ...common, name: 'Stretch', rule: 'at_least', amount: 1 },
		{ ...common, name: 'Walk', unit: 'km', rule: 'at_least', amount: 2 },
		{ ...common, name: 'Snacks', unit: '$', rule: 'under', amount: 5 },
		{ ...common, name: 'Coffees', rule: 'under', amount: 2, missingIsZero: true }
	]);
	addTrackers(username, [{ ...common, name: 'New', rule: 'at_least', amount: 3 }], today);
	addEntries(username, 'Walk', [[yesterday, 0]]);
	addMoods(username, [[addDays(today, -3), 6]]);
	return username;
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`yesterday with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('only what’s missing is asked for, until nothing is', async ({ page }) => {
			await logIn(page, addSomeone());
			const link = (n: number) =>
				page.getByRole('link', { name: `${n} missing from yesterday`, exact: true });
			const section = page.getByRole('region', { name: 'missing from yesterday' });
			await expect(link(4)).toHaveAttribute('href', '#yesterday');
			await expect(section.locator('b')).toHaveText([
				...['Read', 'Stretch', 'Snacks', 'How was yesterday?']
			]);

			await section.getByLabel('Yesterday: Read', { exact: true }).fill('12');
			await section.getByRole('button', { name: 'Save yesterday: Read' }).click();
			await expect(page.getByRole('status')).toContainText('Read: 12 pages');
			await expect(link(3)).toBeVisible();
			await section.getByRole('button', { name: 'Not done yesterday: Stretch' }).click();
			await expect(link(2)).toBeVisible();
			await section.getByLabel('Yesterday: Snacks', { exact: true }).fill('0');
			await section.getByRole('button', { name: 'Save yesterday: Snacks' }).click();
			await expect(section.getByRole('heading')).toHaveText('One thing missing from yesterday');
			await section.getByRole('button', { name: 'Mood 8 of 10', exact: true }).click();
			await expect(page.getByRole('status')).toContainText('Mood saved');
			await expect(section).toHaveCount(0);
			await expect(page.getByText('missing from yesterday')).toHaveCount(0);

			await page.goto(`/?day=${yesterday}`);
			await expect(page.getByLabel('Total for Read', { exact: true })).toHaveValue('12');
			await expect(page.getByLabel('Total for Snacks', { exact: true })).toHaveValue('0');
			await expect(page.getByRole('radio', { name: 'Mood 8 of 10', exact: true })).toBeChecked();
			// It's only about today.
			await expect(page.getByText('missing from yesterday')).toHaveCount(0);
		});
	});
}

test('the focus goes to what’s left, and then to the numbers of today', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Read', unit: 'pages', rule: 'at_least', amount: 10 },
		{ ...common, name: 'Stretch', rule: 'at_least', amount: 1 }
	]);
	await logIn(page, username);
	await hasStarted(page);
	await page.getByLabel('Yesterday: Read', { exact: true }).fill('12');
	await page.keyboard.press('Enter');
	await expect(
		page.getByRole('heading', { name: 'One thing missing from yesterday' })
	).toBeFocused();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { name: 'Today’s numbers' })).toBeFocused();

	// Saving today's total leaves the focus where it was.
	const read = page.getByLabel('Total for Read', { exact: true });
	await read.fill('3');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('status')).toContainText('Read: 3 pages');
	await expect(read).toBeFocused();
});

test('a score keeps what was added to that day in the meantime', async ({ page }) => {
	const username = addPerson();
	addMoods(username, [[addDays(today, -3), 6]]);
	await logIn(page, username);
	const section = page.getByRole('region', { name: 'missing from yesterday' });
	await expect(section).toBeVisible();
	// Such as on another device, while this page was open.
	const mood = { value: 3, note: 'Rain', feelings: ['Calm'], tags: ['Outside'] };
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	setMood(db, id, yesterday, mood);
	await section.getByRole('button', { name: 'Mood 8 of 10', exact: true }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved');
	expect(listMoods(db, id, yesterday, yesterday).get(yesterday)).toEqual({ ...mood, value: 8 });
});
