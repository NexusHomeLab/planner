import { expect, test } from '@playwright/test';
import { addDays, periodAround } from '#lib/day.ts';
import { formatMonth, formatWeekday } from '#lib/format.ts';
import { fullWeeks } from '#lib/review.ts';
import { addEntries, addMoods, addPerson, addTrackers, addWeeklyChange, logIn } from './person.ts';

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

	const byWeek = page.getByRole('img', { name: /over limit/ });
	await expect(byWeek).toHaveAttribute('aria-label', /: 35, over limit; 7; none; none$/);
	await expect(card('Budget averages')).toContainText('21');
	await expect(card('Budget averages')).toContainText('limit 14');
	await page.getByRole('link', { name: 'Per day' }).click();
	await expect(byWeek).toHaveAttribute('aria-label', /: 5, over limit; 1; none; none$/);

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

test('a budget without data says so, and goals are only shown', async ({ page }) => {
	const username = addPerson();
	const [monday] = fullWeeks(today, 1)[0];
	addTrackers(
		username,
		[
			{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'week', amount: 70 },
			{ ...common, name: 'Savings', unit: '$', rule: 'reach', period: null, amount: 200 },
			{ ...common, name: 'Run', rule: 'reach', period: null, steps: ['Run 2K', 'Run 5K'] }
		],
		monday
	);
	addEntries(username, 'Savings', [[monday, 50]]);
	await logIn(page, username);
	await page.goto('/progress?per=nonsense');
	await expect(page.getByRole('listitem').filter({ hasText: 'Snacks' })).toContainText(
		'Not enough yet'
	);
	await expect(page.getByRole('link', { name: 'Per week' })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await expect(page.getByText('$50 of $200')).toBeVisible();
	await expect(page.getByText('0 of 2 steps')).toBeVisible();
	const goals = page
		.locator('section')
		.filter({ has: page.getByRole('heading', { name: 'Goals', exact: true }) });
	await expect(goals).toContainText('Savings');
	await expect(goals.getByRole('button')).toHaveCount(0);

	// Its only entry is in the last week, so the weeks before have none.
	addEntries(username, 'Snacks', [[monday, 20]]);
	await page.goto('/progress?per=month');
	await expect(
		page.getByRole('img', { name: /none; none; none; \$608, over limit$/ })
	).toBeVisible();
	await expect(page.getByText('limit $304')).toBeVisible();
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

test('moods are summed up, and differences need enough days', async ({ page }) => {
	const username = addPerson();
	const [monday] = fullWeeks(today, 4)[0];
	const day = (index: number) => addDays(monday, index);
	// Family on 5 days with mood 4, and 5 days without it with mood 3. Work is only on 1 day.
	addMoods(username, [
		...[0, 1, 2, 3, 4].map((i): [string, number, string] => [day(i), 4, 'Family']),
		...[7, 8, 9, 10].map((i): [string, number] => [day(i), 3]),
		[day(11), 3, 'Work'],
		[today, 1]
	]);
	// A habit can have the same name as a tag, and is compared by itself.
	addTrackers(
		username,
		[{ ...common, name: 'Family', rule: 'at_least', period: 'day', amount: 1 }],
		monday
	);
	addEntries(
		username,
		'Family',
		[7, 8, 9, 10, 11].map((i) => [day(i), 1])
	);
	await logIn(page, username);
	await page.goto('/progress');
	// A month that hasn't come, or isn't one, gives the current month.
	for (const month of ['2999-01', 'abc']) {
		await page.goto(`/progress?month=${month}`);
		await expect(
			page.getByRole('heading', { name: `Mood in ${formatMonth(today)}` })
		).toBeVisible();
	}
	const review = page
		.locator('section')
		.filter({ has: page.getByRole('heading', { name: /^Mood in/ }) });
	await expect(review.getByRole('listitem').filter({ hasText: 'Good' })).toContainText('50%');
	await expect(review.getByRole('listitem').filter({ hasText: 'Rough' })).toContainText(/\b0%/);
	await expect(review.getByRole('listitem').filter({ hasText: 'Mon' })).toContainText('3.5');
	await expect(review.getByRole('listitem').filter({ hasText: 'Sun' })).toContainText('–');
	await expect(review.getByRole('listitem').filter({ hasText: 'Family' })).toContainText([
		'−1.0',
		'+1.0'
	]);
	await expect(review.getByRole('listitem').filter({ hasText: 'Work' })).toHaveCount(0);

	// Over 12 weeks it takes 8 days on both sides.
	await page.getByRole('link', { name: 'Last 12 weeks' }).click();
	await expect(review.getByRole('listitem').filter({ hasText: 'Family' })).toHaveCount(0);

	// Days to come can't be opened.
	await expect(page.locator('a[href*="/calendar?day="]')).toHaveCount(Number(today.slice(8)));
	await expect(page.getByRole('link', { name: 'Next month' })).toHaveCount(0);
	await page.getByRole('link', { name: 'Previous month' }).click();
	const lastMonth = formatMonth(addDays(`${today.slice(0, 7)}-01`, -1));
	await expect(page.getByRole('heading', { name: `Mood in ${lastMonth}` })).toBeVisible();
	await page.getByRole('link', { name: 'Next month' }).click();
	await page.getByRole('link', { name: `${formatWeekday(today)}, Rough` }).click();
	await expect(page).toHaveURL(`/calendar?day=${today}`);
});

test('a first full week with a mood every day is 100% checked in', async ({ page }) => {
	const username = addPerson();
	const [monday] = fullWeeks(today, 1)[0];
	addMoods(
		username,
		[0, 1, 2, 3, 4, 5, 6].map((i): [string, number] => [addDays(monday, i), 4])
	);
	await logIn(page, username);
	await page.goto('/progress');
	const card = page.locator('section').filter({
		has: page.getByRole('heading', { name: 'Days checked in', exact: true })
	});
	await expect(card).toContainText('100%');
	// There's nothing before it to compare with.
	await expect(card).not.toContainText('pts');
});

test('one change for this week is shown on Today', async ({ page, baseURL }) => {
	await logIn(page, addPerson());
	await page.goto('/progress');
	await page.getByLabel('One change this week').fill('An invented change');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toContainText('Saved.');
	await expect(page.getByLabel('One change this week')).toHaveValue('An invented change');
	await page.getByRole('link', { name: 'Today', exact: true }).click();
	await expect(page.getByText('This week: An invented change')).toBeVisible();
	const tooLong = await page.request.post('/progress', {
		form: { change: 'x'.repeat(91) },
		headers: { origin: baseURL! }
	});
	expect(tooLong.status()).toBe(400);
	await page.reload();
	await expect(page.getByText('This week: An invented change')).toBeVisible();
	await page.goto(`/?day=${addDays(today, -7)}`);
	await expect(page.getByText('An invented change')).toHaveCount(0);

	await page.goto('/progress');
	await page.getByLabel('One change this week').fill('');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toContainText('Removed.');
	await page.goto('/');
	await expect(page.getByText('An invented change')).toHaveCount(0);
});

test('a change from an earlier week stays until it’s cleared', async ({ page }) => {
	const username = addPerson();
	addWeeklyChange(username, addDays(periodAround(today, 'week')[0], -14), 'An older change');
	await logIn(page, username);
	await expect(page.getByText('This week: An older change')).toBeVisible();

	await page.goto('/progress');
	await expect(page.getByLabel('One change this week')).toHaveValue('An older change');
	await page.getByLabel('One change this week').fill('');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toContainText('Removed.');
	await page.goto('/');
	await expect(page.getByText('An older change')).toHaveCount(0);
	await page.goto(`/?day=${addDays(today, -7)}`);
	await expect(page.getByText('That week: An older change')).toBeVisible();
});

test('a year of data takes less than a second', async ({ page }) => {
	const username = addPerson();
	const names = Array.from({ length: 12 }, (_, i) => `Tracker ${i}`);
	const days = Array.from({ length: 365 }, (_, i) => addDays(today, -i));
	addTrackers(
		username,
		names.map((name, i) => ({
			...common,
			name,
			rule: i < 8 ? 'at_least' : 'under',
			period: 'day',
			amount: 1
		})),
		days.at(-1)
	);
	for (const name of names)
		addEntries(
			username,
			name,
			days.map((day, i) => [day, i % 3])
		);
	addMoods(
		username,
		days.map((day, i) => [day, 1 + (i % 5), i % 2 ? 'Work' : 'Family'])
	);
	await logIn(page, username);

	// The fastest of three, because other tests use the same machine at the same time.
	const times = [];
	for (let i = 0; i < 3; i++) {
		const start = performance.now();
		await page.goto('/progress?weeks=12');
		await expect(page.getByRole('heading', { name: 'Tracker 11' })).toBeVisible();
		times.push(performance.now() - start);
	}
	expect(Math.min(...times)).toBeLessThan(1000);
});
