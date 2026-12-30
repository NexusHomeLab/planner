import { expect, test } from '@playwright/test';
import { localDay } from '#lib/day.ts';
import { formatWeekday } from '#lib/format.ts';
import { openDatabase } from '#lib/server/db/open.ts';
import { findLogin, setTimeZone } from '#lib/server/db/user.ts';
import { addPerson, addTrackers, databasePath, logIn } from './person.ts';

// These zones are always on different calendar days. Moving the synthetic person's
// server-side local day forward models midnight without changing the system clock
// for parallel tests, or waking a real user.
const beforeZone = 'Pacific/Pago_Pago';
const afterZone = 'Pacific/Kiritimati';
const tracker = {
	name: 'Water',
	unit: 'glasses',
	rule: 'at_least',
	period: 'day',
	amount: 8,
	dueDay: null,
	missingIsZero: false
} as const;
function moveToNextLocalDay(username: string) {
	using db = openDatabase(databasePath);
	setTimeZone(db, findLogin(db, username)!.id, afterZone);
}

test('saving Today does not pin its address before the next local day', async ({ page }) => {
	const username = addPerson(beforeZone);
	addTrackers(username, [tracker]);
	await logIn(page, username);
	const total = page.getByRole('spinbutton', { name: 'Total for Water' });
	await total.fill('2');
	await page.getByRole('button', { name: 'Save total for Water' }).click();
	await expect(page.getByRole('status')).toContainText('Water: 2 glasses');
	expect(new URL(page.url()).searchParams.has('day')).toBe(false);

	moveToNextLocalDay(username);
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		formatWeekday(localDay(new Date(), afterZone))
	);
	await expect(total).toHaveValue('');
});

test('an amount typed on the earlier day stays on that day after the local date changes', async ({
	page
}) => {
	const username = addPerson(beforeZone);
	addTrackers(username, [tracker]);
	await logIn(page, username);
	const earlier = localDay(new Date(), beforeZone);
	const total = page.getByRole('spinbutton', { name: 'Total for Water' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(formatWeekday(earlier));
	await total.fill('5');
	moveToNextLocalDay(username);
	// Submit the still-open form without reloading its old displayed date.
	await page.getByRole('button', { name: 'Save total for Water' }).click();
	await expect(page.getByRole('status')).toContainText('Water: 5 glasses');
	await page.reload();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		formatWeekday(localDay(new Date(), afterZone))
	);
	await expect(total).toHaveValue('');
	await page.goto('/?day=' + earlier);
	await expect(total).toHaveValue('5');
	await total.fill('6');
	await page.getByRole('button', { name: 'Save total for Water' }).click();
	await expect(page.getByRole('status')).toContainText('Water: 6 glasses');
	expect(new URL(page.url()).searchParams.get('day')).toBe(earlier);
	await expect(total).toHaveValue('6');
});

test('budget and mood saves and a rollover undo keep the current view unpinned', async ({
	page
}) => {
	const username = addPerson(beforeZone);
	addTrackers(username, [
		tracker,
		{ ...tracker, name: 'Food', unit: 'rupees', rule: 'under', amount: 50 }
	]);
	await logIn(page, username);
	const earlier = localDay(new Date(), beforeZone);
	const budget = page.getByRole('spinbutton', { name: 'Total for Food' });
	await budget.fill('10');
	await page.getByRole('button', { name: 'Save total for Food' }).click();
	await expect(page.getByRole('status')).toContainText('Food: 10 rupees');
	expect(new URL(page.url()).searchParams.has('day')).toBe(false);
	await page.locator('.moods').getByText('7', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	expect(new URL(page.url()).searchParams.has('day')).toBe(false);
	const total = page.getByRole('spinbutton', { name: 'Total for Water' });
	await total.fill('5');
	moveToNextLocalDay(username);
	await page.getByRole('button', { name: 'Save total for Water' }).click();
	await expect(page.getByRole('status')).toContainText('Water: 5 glasses');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		formatWeekday(localDay(new Date(), afterZone))
	);
	await page.getByRole('button', { name: 'Undo', exact: true }).click();
	await expect(page.getByRole('status')).toContainText('Undone.');
	expect(new URL(page.url()).searchParams.has('day')).toBe(false);
	await page.goto('/?day=' + earlier);
	await expect(total).toHaveValue('');
	await expect(budget).toHaveValue('10');
	await expect(page.getByRole('radio', { checked: true })).toHaveValue('7');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('Today stays unpinned, while a past-day save stays on that day', async ({ page }) => {
		const username = addPerson(beforeZone);
		addTrackers(username, [tracker]);
		await logIn(page, username);
		const earlier = localDay(new Date(), beforeZone);
		const total = page.getByRole('spinbutton', { name: 'Total for Water' });
		await total.fill('3');
		await page.getByRole('button', { name: 'Save total for Water' }).click();
		await expect(page.getByRole('status')).toContainText('Water: 3 glasses');
		expect(new URL(page.url()).searchParams.has('day')).toBe(false);
		moveToNextLocalDay(username);
		await page.goto(page.url().split('?')[0]);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(
			formatWeekday(localDay(new Date(), afterZone))
		);
		await page.goto('/?day=' + earlier);
		await expect(total).toHaveValue('3');
		await total.fill('4');
		await page.getByRole('button', { name: 'Save total for Water' }).click();
		await expect(page.getByRole('status')).toContainText('Water: 4 glasses');
		expect(new URL(page.url()).searchParams.get('day')).toBe(earlier);
	});
});
