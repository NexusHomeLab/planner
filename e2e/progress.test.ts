import { expect, test, type Locator } from '@playwright/test';
import { addDays, periodAround } from '#lib/day.ts';
import { formatMonth, formatPart, formatPeriod, formatWeekday } from '#lib/format.ts';
import { setMood } from '../src/lib/server/db/mood.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import {
	addEntries,
	addMoods,
	addPerson,
	addTrackers,
	addWeeklyChange,
	databasePath,
	logIn
} from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const common = { unit: '', dueDay: null, missingIsZero: false };
const habit = { ...common, rule: 'at_least', period: 'day', amount: 1 } as const;
const lastMonday = addDays(periodAround(today, 'week')[0], -7);
const lastWeek = `/progress?by=week&day=${lastMonday}`;

test('a week, a month and a year show what the rules work out', async ({ page }) => {
	const username = addPerson();
	addTrackers(
		username,
		[
			{ ...habit, name: 'Stretch' },
			{ ...common, name: 'Coffees', rule: 'under', period: 'day', amount: 2 }
		],
		'2020-01-01'
	);
	// Last week 4 of 7 days, and none in the week before.
	addEntries(
		username,
		'Stretch',
		[0, 1, 2, 3].map((i) => [addDays(lastMonday, i), 1])
	);
	addEntries(username, 'Coffees', [
		[lastMonday, 5],
		[addDays(lastMonday, 1), 1]
	]);

	await logIn(page, username);
	await page.getByRole('link', { name: 'Progress' }).click();
	await expect(page.getByRole('link', { name: 'Week', exact: true })).toHaveAttribute(
		'aria-current',
		'true'
	);
	await expect(page.getByRole('link', { name: 'Next week' })).toBeDisabled();
	await page.getByRole('link', { name: 'Previous week' }).click();
	const week = formatPeriod(lastMonday, addDays(lastMonday, 6), 'week');
	await expect(page.getByRole('heading', { name: week })).toBeVisible();

	const card = (name: string) =>
		page.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) });
	await expect(card('Habits done')).toContainText('57%');
	await expect(card('Habits done')).toContainText('up 57 pts');
	await expect(card('Within budget')).toContainText('50%');
	await expect(card('Average mood')).toContainText('Not enough yet');
	await expect(card('Habits').getByRole('img')).toHaveAccessibleName(
		'Mon 100%, Tue 100%, Wed 100%, Thu 100%, Fri 0%, Sat 0%, Sun 0%'
	);
	await expect(page.getByText('Done on 4 days since it started')).toBeVisible();
	await expect(card('Budgets')).toContainText('3 a day');
	await expect(card('Budgets')).toContainText('limit 2, 6 in total');
	await expect(card('Budgets').getByRole('img')).toHaveAccessibleName(
		'Mon 5, over limit; Tue 1; Wed none; Thu none; Fri none; Sat none; Sun none'
	);

	// The same day stays chosen.
	const sunday = addDays(lastMonday, 6);
	await page.getByRole('link', { name: 'Month', exact: true }).click();
	await expect(card('Habits').getByRole('img')).toHaveAccessibleName(/^1/);
	await page.getByRole('link', { name: 'Year', exact: true }).click();
	await expect(page.getByRole('heading', { name: sunday.slice(0, 4), exact: true })).toBeVisible();
	await expect(card('Habits').getByRole('img')).toHaveAccessibleName(/^Jan /);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
	await page.getByRole('link', { name: 'Week', exact: true }).click();
	await expect(page.getByRole('heading', { name: week })).toBeVisible();
});

test('a habit says since when it counts, and on how many days it was done', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...habit, name: 'New' }], today);
	addTrackers(username, [{ ...habit, name: 'Recent' }], addDays(lastMonday, 2));
	const start = addDays(lastMonday, -100);
	addTrackers(username, [{ ...habit, name: 'One' }], start);
	const done = Array.from({ length: 26 }, (_, i): [string, number] => [addDays(start, i), 1]);
	addEntries(username, 'One', done);

	await logIn(page, username);
	await page.goto('/progress');
	const row = (name: string) =>
		page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });
	await expect(row('New')).toContainText('Done on 0 days since it started');
	await page.goto(lastWeek);
	await expect(row('New')).toHaveCount(0);
	await expect(row('Recent').getByRole('img')).toHaveAccessibleName(
		'Mon none, Tue none, Wed 0%, Thu 0%, Fri 0%, Sat 0%, Sun 0%'
	);
	await expect(row('One')).toContainText('Done on 26 days since it started');
});

test('a budget without data says so, and goals are only shown', async ({ page }) => {
	const username = addPerson();
	addTrackers(
		username,
		[
			{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'week', amount: 70 },
			{ ...common, name: 'Rent', unit: '$', rule: 'under', period: 'month', amount: 900 },
			{ ...common, name: 'Savings', unit: '$', rule: 'reach', period: null, amount: 200 },
			{ ...common, name: 'Run', rule: 'reach', period: null, steps: ['Run 2K', 'Run 5K'] }
		],
		lastMonday
	);
	addEntries(username, 'Savings', [[lastMonday, 50]]);
	addEntries(username, 'Snacks', [[lastMonday, 20]]);
	addEntries(username, 'Rent', [[lastMonday, 300]]);
	await logIn(page, username);
	const row = (name: string) => page.getByRole('listitem').filter({ hasText: name });
	await page.goto('/progress?by=nonsense');
	await expect(row('Snacks')).toContainText('Not enough yet');
	await expect(page.getByText('$50 of $200')).toBeVisible();
	await expect(page.getByText('0 of 2 steps')).toBeVisible();
	const goals = page
		.locator('section')
		.filter({ has: page.getByRole('heading', { name: 'Goals', exact: true }) });
	await expect(goals).toContainText('Savings');
	await expect(goals.getByRole('button')).toHaveCount(0);

	await page.goto(lastWeek);
	const budgets = page
		.locator('section')
		.filter({ has: page.getByRole('heading', { name: 'Budgets', exact: true }) });
	await expect(budgets).toContainText('$20 a week');
	await expect(budgets).toContainText('limit $70, $20 in total');
	await expect(budgets).toContainText('logged. The limit is for a month.');
});

test('an archived habit still counts for the weeks it was used', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...habit, name: 'Kept' }], lastMonday);
	addTrackers(username, [{ ...habit, name: 'Dropped' }], lastMonday);
	addEntries(
		username,
		'Kept',
		Array.from({ length: 7 }, (_, i) => [addDays(lastMonday, i), 1])
	);
	await logIn(page, username);
	await page.goto('/trackers');
	await page.getByRole('button', { name: 'Archive Dropped' }).click();
	await expect(page.getByText('Archived (1)')).toBeVisible();

	await page.goto('/progress');
	await expect(page.getByRole('heading', { name: 'Kept' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Dropped' })).toHaveCount(0);
	await page.goto(lastWeek);
	await expect(page.getByRole('heading', { name: 'Dropped' })).toBeVisible();
	await expect(page.locator('section').filter({ hasText: 'Habits done' })).toContainText('50%');
});

test('moods are summed up, and differences need enough days', async ({ page }) => {
	const username = addPerson();
	const first = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
	const day = (index: number) => addDays(first, index);
	const weekday = (index: number) => formatPart(day(index), day(index), 'day');
	// Family on 5 days with mood 4, and 5 days without it with mood 3. Work is only on 1 day.
	addMoods(username, [
		...[0, 1, 2, 3, 4].map((i): [string, number, string] => [day(i), 4, 'Family']),
		...[7, 8, 9, 10].map((i): [string, number] => [day(i), 3]),
		[day(11), 3, 'Work']
	]);
	// A habit can have the same name as a tag, and is compared by itself.
	addTrackers(username, [{ ...habit, name: 'Family' }], first);
	addEntries(
		username,
		'Family',
		[7, 8, 9, 10, 11].map((i) => [day(i), 1])
	);
	await logIn(page, username);
	await page.goto(`/progress?by=month&day=${day(20)}`);
	const review = page
		.locator('section')
		.filter({ has: page.getByRole('heading', { name: formatMonth(first) }) });
	const item = (text: string | RegExp) => review.getByRole('listitem').filter({ hasText: text });
	await expect(review.getByRole('listitem', { name: 'Mood 4: 5 days' })).toBeVisible();
	await expect(review.getByRole('listitem', { name: 'Mood 1: 0 days' })).toBeVisible();
	await expect(item(weekday(0))).toContainText('3.5');
	await expect(item(weekday(5))).toContainText('–');
	await expect(item(/Family.*\d/)).toContainText(['−1.0', '+1.0']);
	await expect(item('Work')).toHaveCount(0);

	// Over a year it takes 8 days on both sides.
	await page.getByRole('link', { name: 'Year', exact: true }).click();
	await expect(review.getByText('It takes 8 days with it and 8 without.')).toBeVisible();
	await expect(item(/Family.*\d/)).toHaveCount(0);

	// Days to come can't be opened.
	await page.goto('/progress');
	await expect(page.locator('a[href*="&day="][aria-label*="mood" i]')).toHaveCount(
		Number(today.slice(8))
	);
	await expect(page.getByRole('link', { name: 'Next month' })).toBeDisabled();
	await page.getByRole('link', { name: 'Previous month' }).click();
	await expect(page.getByRole('heading', { name: formatMonth(first), exact: true })).toBeVisible();
	await page.getByRole('link', { name: 'Next month' }).click();
	await expect(page.getByRole('heading', { name: formatMonth(today), exact: true })).toBeVisible();
});

test('a first full week with a mood every day is 100% checked in', async ({ page }) => {
	const username = addPerson();
	addMoods(
		username,
		[0, 1, 2, 3, 4, 5, 6].map((i): [string, number] => [addDays(lastMonday, i), 4])
	);
	await logIn(page, username);
	await page.goto(lastWeek);
	const card = page.locator('section').filter({
		has: page.getByRole('heading', { name: 'Days checked in', exact: true })
	});
	await expect(card).toContainText('100%');
	// There's nothing before it to compare with.
	await expect(card).not.toContainText('pts');
});

test('no page shows or asks for a change for the week', async ({ page }) => {
	const username = addPerson();
	addWeeklyChange(username, addDays(periodAround(today, 'week')[0], -7), 'An invented change');
	await logIn(page, username);
	for (const address of ['/', `/?day=${addDays(today, -7)}`, '/progress']) {
		await page.goto(address);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect(await page.content()).not.toMatch(/An invented change|One change this week/);
	}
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
		await page.goto('/progress?by=year');
		await expect(page.getByRole('heading', { name: 'Tracker 11' })).toBeVisible();
		times.push(performance.now() - start);
	}
	expect(Math.min(...times)).toBeLessThan(1000);
});

test('a habit with an amount shows its average and what’s missing', async ({ page }) => {
	const username = addPerson();
	const water = { ...habit, name: 'Water', unit: 'glasses', amount: 8 };
	const walk = { ...habit, name: 'A walk with quite a long name', unit: 'steps', amount: 10000 };
	addTrackers(username, [water, walk, { ...habit, name: 'Stretch' }], '2020-01-01');
	addEntries(username, 'Water', [
		[addDays(lastMonday, -7), 5],
		[lastMonday, 6],
		[addDays(lastMonday, 2), 7]
	]);
	await logIn(page, username);
	await page.goto(lastWeek);
	const card = page.locator('section').filter({
		has: page.getByRole('heading', { name: 'Average amounts', exact: true })
	});
	const row = (name: string) => card.getByRole('listitem').filter({ hasText: name });

	await expect(row('Water')).toContainText('6.5 glasses a day');
	await expect(row('Water')).toContainText('up 1.5 glasses');
	await expect(row('Water')).toContainText('target 8 glasses, 1.5 glasses below, 2 days logged');
	await expect(row('Water').getByRole('img')).toHaveAccessibleName(
		'Mon 6 glasses, below target; Tue none; Wed 7 glasses, below target; Thu none; Fri none; Sat none; Sun none'
	);
	await expect(row('Water')).not.toContainText('from today');
	await expect(row('A walk')).toContainText('Not enough yet');
	await expect(row('Stretch')).toHaveCount(0);

	// A year that isn't over, unless it's the first day of one.
	const yesterday = addDays(today, -1);
	addEntries(username, 'A walk with quite a long name', [[yesterday, 7400]]);
	await page.goto(`/progress?by=year&day=${today}`);
	if (yesterday.slice(0, 4) === today.slice(0, 4)) {
		await expect(row('A walk')).toContainText('7,400 steps a day');
		await expect(row('A walk')).toContainText(
			'steps a day from today brings this year’s average to the target.'
		);
	}
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('feelings are counted, and compared only with enough days on both sides', async ({ page }) => {
	const username = addPerson();
	const first = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
	const day = (index: number) => addDays(first, index);
	{
		using db = openDatabase(databasePath);
		const { id } = findLogin(db, username)!;
		const log = (index: number, value: number, ...feelings: string[]) =>
			setMood(db, id, day(index), { value, note: '', tags: [], feelings });
		for (const i of [0, 1, 2, 3, 4]) log(i, 8, 'Calm');
		for (const i of [5, 6, 7, 8, 9]) log(i, 5);
		log(10, 5, 'Sad');
		log(-1, 5, 'Sad');
	}
	addTrackers(username, [{ ...habit, name: 'Walk' }], first);
	addEntries(
		username,
		'Walk',
		[0, 1, 2, 3, 5].map((i): [string, number] => [day(i), 1])
	);
	await logIn(page, username);
	await page.goto(`/progress?by=month&day=${first}`);
	const row = (name: string) =>
		page.getByRole('listitem').filter({ has: page.getByRole('heading', { name, exact: true }) });
	await expect(row('Calm')).toContainText('5 of 11 days');
	await expect(row('Calm')).toContainText('0 of 1 the month before');
	await expect(row('Calm').getByRole('row')).toHaveText([
		'With itWithout',
		'Average mood8.05.0',
		'Walk done80%17%'
	]);
	await expect(row('Sad')).toContainText('1 of 11 days');
	await expect(row('Sad').getByRole('table')).toHaveCount(0);
	await expect(page.getByText('It doesn’t show a cause.').last()).toBeVisible();
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);

	// A week can't have enough days.
	await page.goto(`/progress?by=week&day=${day(4)}`);
	await expect(page.getByText(/^Not enough yet to compare days/)).toBeVisible();
});

test('the page stays where it is when clicking around in the calendar', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...habit, name: 'Water', unit: 'glasses', amount: 8 }]);
	addEntries(username, 'Water', [[today, 8]]);
	addMoods(username, [[today, 5]]);
	await logIn(page, username);
	await page.goto('/progress?by=week');
	// Not every browser makes up for what changes above.
	await page.addStyleTag({ content: '* { overflow-anchor: none !important }' });
	const month = page.locator('#month');
	const [first] = periodAround(addDays(periodAround(today, 'month')[0], -1), 'month');

	/** Clicks something and checks that it's in the same place once the page shows `day`. */
	const stays = async (link: Locator, day: string) => {
		await link.scrollIntoViewIfNeeded();
		const before = (await link.boundingBox())!.y;
		await link.click();
		await expect(month.getByRole('heading', { name: formatWeekday(day) })).toBeVisible();
		await expect
			.poll(async () => Math.abs((await link.boundingBox())!.y - before))
			.toBeLessThanOrEqual(1);
	};
	await stays(
		month.getByRole('link', { name: 'Previous month' }),
		addDays(periodAround(today, 'month')[0], -1)
	);
	for (const day of [first, addDays(first, 9), addDays(first, 20)]) {
		await stays(month.getByRole('link', { name: formatWeekday(day) }), day);
	}
});
