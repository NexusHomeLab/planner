import { expect, test } from '@playwright/test';
import { addDays } from '#lib/day.ts';
import { fullWeeks } from '#lib/review.ts';
import { addEntries, addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const common = { unit: '', dueDay: null, missingIsZero: false };

test('the 4 and 12 week views show what the rules work out', async ({ page }) => {
	const username = addPerson();
	addTrackers(
		username,
		[
			{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 },
			{ ...common, name: 'Coffees', rule: 'under', period: 'day', amount: 2 }
		],
		'2020-01-01'
	);
	// In the last 4 full weeks: 14 of 28 days. In the 12: 14 of 84. In the 4 before: none.
	const [monday] = fullWeeks(today, 4)[0];
	const days = Array.from({ length: 14 }, (_, i) => addDays(monday, i));
	addEntries(
		username,
		'Stretch',
		days.map((day) => [day, 1])
	);
	// One week over the limit and one within it. The entry for today doesn't count.
	addEntries(username, 'Coffees', [
		[monday, 5],
		[addDays(monday, 7), 1],
		[today, 50]
	]);

	await logIn(page, username);
	await page.getByRole('link', { name: 'Progress' }).click();
	const card = (name: string) =>
		page.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) });
	await expect(card('Habits done')).toContainText('50%');
	await expect(card('Habits done')).toContainText('up 50 pts');
	await expect(card('Weeks in budget')).toContainText('50%');
	await expect(card('Average mood')).toContainText('Not enough yet');
	await expect(page.getByRole('img', { name: 'By week: 100%, 100%, 0%, 0%' })).toBeVisible();
	await expect(page.getByText('14 of 24 bricks')).toBeVisible();

	await page.getByRole('link', { name: 'Last 12 weeks' }).click();
	await expect(card('Habits done')).toContainText('17%');
	await expect(card('Weeks in budget')).toContainText('50%');

	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('a habit without data, or with finished buildings, says so', async ({ page }) => {
	const username = addPerson();
	const habit = { ...common, rule: 'at_least', period: 'day', amount: 1 } as const;
	const lastWeek = fullWeeks(today, 1)[0][0];
	addTrackers(username, [{ ...habit, name: 'New' }], today);
	addTrackers(username, [{ ...habit, name: 'Recent' }], lastWeek);
	const start = addDays(lastWeek, -100);
	addTrackers(username, [{ ...habit, name: 'One' }], start);
	addTrackers(username, [{ ...habit, name: 'Two' }], start);
	const done = (count: number) =>
		Array.from({ length: count }, (_, i): [string, number] => [addDays(start, i), 1]);
	addEntries(username, 'One', done(26));
	addEntries(username, 'Two', done(61));

	await logIn(page, username);
	await page.goto('/progress');
	const row = (name: string) =>
		page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });
	await expect(row('New')).toContainText('Not enough yet');
	await expect(row('New')).toContainText('0 of 24 bricks');
	await expect(row('Recent').getByRole('img')).toHaveAccessibleName(
		'By week: none, none, none, 0%'
	);
	await expect(row('One')).toContainText('2 of 12 bricks, 1 building finished');
	await expect(row('Two')).toContainText('1 of 12 bricks, 2 buildings finished');
});

test('an archived habit counts for its weeks, but isn’t listed', async ({ page }) => {
	const username = addPerson();
	const habit = { ...common, rule: 'at_least', period: 'day', amount: 1 } as const;
	const [monday] = fullWeeks(today, 4)[0];
	addTrackers(username, [{ ...habit, name: 'Kept' }], monday);
	addTrackers(username, [{ ...habit, name: 'Dropped' }], monday);
	addEntries(
		username,
		'Kept',
		Array.from({ length: 28 }, (_, i) => [addDays(monday, i), 1])
	);
	await logIn(page, username);
	await page.goto('/trackers');
	await page.getByRole('link', { name: 'Dropped' }).click();
	await page.getByRole('button', { name: 'Archive' }).click();
	await expect(page.getByText('Archived (1)')).toBeVisible();

	await page.goto('/progress');
	await expect(page.getByRole('heading', { name: 'Kept' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Dropped' })).toHaveCount(0);
	const done = page.locator('section').filter({ hasText: 'Habits done' });
	await expect(done).toContainText('50%');
});
