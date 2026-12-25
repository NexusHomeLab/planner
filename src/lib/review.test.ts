import { expect, test } from 'vitest';
import { addDays } from './day.ts';
import type { Mood } from './mood.ts';
import {
	averageMood,
	bricks,
	budgetAverage,
	change,
	daysCheckedIn,
	fullWeeks,
	habitsDone,
	habitShare,
	isWithin,
	moodByWeekday,
	moodCounts,
	moodDifferences,
	onTrack,
	weeksInBudget,
	type Tracked
} from './review.ts';
import type { Tracker } from './tracker.ts';

const today = '2026-07-22'; // a Wednesday
const weeks = fullWeeks(today, 2);
const [firstWeek, secondWeek] = weeks.map((week) => [week]);

/** A tracker from Monday 6 July, with entries as July's dates and amounts. */
function tracked(
	fields: Partial<Tracker> & { amount: number },
	july: Record<number, number>
): Tracked {
	const { amount, ...rest } = fields;
	const tracker: Tracker = {
		id: 1,
		name: 'Sample',
		unit: '',
		rule: 'at_least',
		period: 'day',
		startDay: '2026-07-06',
		dueDay: null,
		archivedDay: null,
		missingIsZero: false,
		targets: [{ fromDay: '2026-07-06', amount }],
		steps: [],
		...rest
	};
	const entries = Object.entries(july).map(
		([date, amount]) => [`2026-07-${date.padStart(2, '0')}`, amount] as const
	);
	return { tracker, entries: new Map(entries) };
}

const moods = (...days: [string, number, ...string[]][]) =>
	new Map<string, Mood>(
		days.map(([day, value, ...tags]) => [day, { value, feelings: [], tags, note: '' }])
	);

/*
 * The example, worked out by hand. Weeks: 6 to 12 July, and 13 to 19 July.
 *
 * Water, 8 a day   | 8 8 5 8 - 9 8 | 8 8 8 - - - - | done 5 of 7, then 3 of 7: 8 of 14
 * Swim, 3 a week   | 1 1 1 1 - - - | 1 - - - - - - | done 3 of 3 (not 4), then 1 of 3: 4 of 6
 * Screen, 420 min  | 30 60 90      | 70 80         | 180 / 3 = 60 a day, then 150 / 2 = 75. The limit is
 *   a week         |               |               | 420 / 7 = 60. Both weeks: 330 / 5 = 66
 * Coffees, 2 a day | 7             | 21            | missing is zero: 7 / 7 = 1 a day, then 21 / 7 = 3
 * Weeks in budget: Screen 1 of 2, Coffees 1 of 2: 2 of 4
 * Mood             | 4 2           | 3             | average 9 / 3 = 3, on 3 of 14 days
 */
const water = tracked({ amount: 8 }, { 6: 8, 7: 8, 8: 5, 9: 8, 11: 9, 12: 8, 13: 8, 14: 8, 15: 8 });
const swim = tracked({ amount: 3, period: 'week' }, { 6: 1, 7: 1, 8: 1, 9: 1, 13: 1 });
const screen = tracked(
	{ amount: 420, rule: 'under', period: 'week' },
	{ 6: 30, 7: 60, 8: 90, 13: 70, 14: 80 }
);
const coffees = tracked({ amount: 2, rule: 'under', missingIsZero: true }, { 6: 7, 13: 21 });

test('the example worked out by hand', () => {
	expect(habitShare(water, weeks)).toBeCloseTo(8 / 14);
	expect(habitShare(swim, weeks)).toBeCloseTo(4 / 6);
	expect(habitsDone([water, swim], weeks)).toBeCloseTo((8 / 14 + 4 / 6) / 2);
	expect(budgetAverage(screen, weeks)).toEqual({ used: 66, limit: 60 });
	expect(budgetAverage(coffees, weeks)).toEqual({ used: 2, limit: 2 });
	expect(weeksInBudget([screen, coffees], weeks)).toBe(0.5);
	const logged = moods(['2026-07-06', 4], ['2026-07-07', 2], ['2026-07-13', 3]);
	expect(averageMood(logged, weeks)).toBe(3);
	expect(daysCheckedIn(logged, weeks, '2026-07-01')).toBeCloseTo(3 / 14);
	expect(moodCounts(logged, weeks)).toEqual([0, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
	// Mondays had 4 and 3, Tuesday had 2.
	expect(moodByWeekday(logged, weeks)).toEqual([3.5, 2, null, null, null, null, null]);
	expect(bricks(water, today).total).toBe(8);
});

test('days before the first mood don’t count as missed', () => {
	const range = fullWeeks(today, 4);
	const [monday] = range[3];
	const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
	expect(
		daysCheckedIn(moods(...week.map((day): [string, number] => [day, 4])), range, monday)
	).toBe(1);
	expect(daysCheckedIn(moods([week[2], 4]), range, week[2])).toBeCloseTo(1 / 5);
	// There's nothing to compare with before that.
	expect(daysCheckedIn(moods([monday, 4]), fullWeeks(today, 4, true), monday)).toBeNull();
});

test('rules 1 and 2: only weeks that are over count, from Monday to Sunday', () => {
	expect(weeks).toEqual([
		['2026-07-06', '2026-07-12'],
		['2026-07-13', '2026-07-19']
	]);
	expect(fullWeeks('2026-07-19', 1)).toEqual([['2026-07-06', '2026-07-12']]); // still Sunday
	expect(fullWeeks('2026-07-20', 1)).toEqual([['2026-07-13', '2026-07-19']]);
	expect(fullWeeks(today, 2, true)).toEqual([
		['2026-06-22', '2026-06-28'],
		['2026-06-29', '2026-07-05']
	]);
});

test('rule 3: days without an entry are left out, or count as zero', () => {
	const fields = { amount: 10, rule: 'under' } as const;
	expect(budgetAverage(tracked(fields, { 6: 14 }), firstWeek)?.used).toBe(14);
	const zero = tracked({ ...fields, missingIsZero: true }, { 6: 14 });
	expect(budgetAverage(zero, firstWeek)?.used).toBe(2);
	// An entry of 0 isn't a missing one.
	expect(budgetAverage(tracked(fields, { 6: 14, 7: 0 }), firstWeek)?.used).toBe(7);
});

test('rule 4: a budget is judged by the limit of that time', () => {
	const targets = [
		{ fromDay: '2026-07-06', amount: 10 },
		{ fromDay: '2026-07-13', amount: 20 }
	];
	const budget = tracked({ amount: 0, rule: 'under', targets }, { 6: 15, 13: 15 });
	expect(weeksInBudget([budget], firstWeek)).toBe(0);
	expect(weeksInBudget([budget], secondWeek)).toBe(1);
	expect(budgetAverage(budget, weeks)).toEqual({ used: 15, limit: 15 });
});

test('rule 5: only days between the start and archiving count', () => {
	const habit = tracked(
		{ amount: 1, startDay: '2026-07-09', archivedDay: '2026-07-14' },
		{ 9: 1, 10: 1, 13: 1 }
	);
	expect(habitShare(habit, weeks)).toBeCloseTo(3 / 5); // 9 to 13 July
	const weekly = tracked({ amount: 5, period: 'week', startDay: '2026-07-11' }, { 11: 1 });
	expect(habitShare(weekly, firstWeek)).toBeCloseTo(1 / 2); // only two days were left
	const budget = tracked(
		{ amount: 1, rule: 'under', missingIsZero: true, startDay: '2026-07-11' },
		{ 11: 4 }
	);
	expect(budgetAverage(budget, firstWeek)?.used).toBe(2);
});

test('rule 6: a week never counts for more than all of it', () => {
	const every = tracked({ amount: 3, period: 'week' }, { 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1 });
	expect(habitShare(every, firstWeek)).toBe(1);
	expect(habitShare(every, weeks)).toBe(0.5); // three extra days don't make up for the next week
});

test('rule 7: weekly limits are divided by 7 and monthly ones by 30.4', () => {
	const monthly = tracked({ amount: 304, rule: 'under', period: 'month' }, { 6: 10, 13: 10.01 });
	expect(budgetAverage(monthly, firstWeek)?.limit).toBeCloseTo(10);
	expect(weeksInBudget([monthly], firstWeek)).toBe(1); // exactly on the limit is within it
	expect(weeksInBudget([monthly], secondWeek)).toBe(0);
	expect(isWithin({ used: (100 / 7) * 7, limit: 100 })).toBe(true);
	// The week without data doesn't count.
	expect(weeksInBudget([tracked({ amount: 5, rule: 'under' }, { 6: 1 })], weeks)).toBe(1);
});

test('rule 9: 24 bricks finish a building and 12 more extend it', () => {
	const after = (count: number) => {
		const days = Array.from({ length: count }, (_, i) => [addDays('2026-07-06', i), 1] as const);
		const habit = { ...tracked({ amount: 1 }, {}), entries: new Map(days) };
		const { finished, laid, needed } = bricks(habit, '2026-12-31');
		return [finished, laid, needed];
	};
	expect(after(0)).toEqual([0, 0, 24]);
	expect(after(23)).toEqual([0, 23, 24]);
	expect(after(24)).toEqual([1, 0, 12]);
	expect(after(35)).toEqual([1, 11, 12]);
	expect(after(36)).toEqual([1, 0, 24]);
	expect(after(60)).toEqual([2, 0, 12]);
	// A weekly habit gets a brick for each day it's done, also above its target.
	expect(bricks(swim, today).total).toBe(5);
	expect(bricks(water, '2026-07-08').total).toBe(2);
});

test.each([
	[4, 5],
	[12, 8]
])('rule 10: over %d weeks a mood difference needs %d days on both sides', (count, needed) => {
	const range = fullWeeks(today, count);
	const start = range[0][0];
	const days = (from: number, length: number, value: number, ...tags: string[]) =>
		Array.from({ length }, (_, i): [string, number, ...string[]] => [
			addDays(start, from + i),
			value,
			...tags
		]);
	const enough = moods(...days(0, needed, 4, 'Outside'), ...days(10, needed, 2.5));
	expect(moodDifferences([], enough, range)).toEqual([
		{ name: 'Outside', difference: 1.5, daysWith: needed, daysWithout: needed }
	]);
	const tooFewWith = moods(...days(0, needed - 1, 4, 'Outside'), ...days(10, needed, 2));
	expect(moodDifferences([], tooFewWith, range)).toEqual([]);
	const tooFewWithout = moods(...days(0, needed, 4, 'Outside'), ...days(10, needed - 1, 2));
	expect(moodDifferences([], tooFewWithout, range)).toEqual([]);
});

test('mood differences compare days a habit was in use, largest first', () => {
	const range = fullWeeks(today, 4); // 22 June to 19 July
	const dates = Array.from({ length: 28 }, (_, i) => addDays('2026-06-22', i));
	const logged = moods(
		// The habit starts on 6 July. It's done on the first 7 days, with mood 2, and then mood 5.
		...dates.map((day): [string, number, ...string[]] => {
			const value = day < '2026-07-06' ? 1 : day < '2026-07-13' ? 2 : 5;
			return day < '2026-07-06' ? [day, value, 'Work'] : [day, value];
		})
	);
	const habit = tracked({ amount: 1 }, { 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1, 12: 1 });
	expect(moodDifferences([habit], logged, range)).toEqual([
		{ name: 'Sample', difference: -3, daysWith: 7, daysWithout: 7 },
		{ name: 'Work', difference: -2.5, daysWith: 14, daysWithout: 14 }
	]);
});

test('on track compares each habit with its own target', () => {
	// The 17 days from 6 to 22 July. Water was done on 8. Swim was done on 5, and asks for 3 in 7 days.
	expect(onTrack(water, today)).toBeCloseTo(8 / 17);
	expect(onTrack(swim, today)).toBeCloseTo(5 / ((17 * 3) / 7));
	expect(onTrack(swim, today)).toBeGreaterThan(onTrack(water, today));
	// Only the last 4 weeks count: from 8 July to 4 August water was done on 6 days.
	expect(onTrack(water, '2026-08-04')).toBeCloseTo(6 / 28);
	// On its first day a habit has asked for one day.
	expect(onTrack(water, '2026-07-06')).toBe(1);
});

test('with too few entries there is no number', () => {
	const before = fullWeeks(today, 2, true);
	expect(habitShare(water, before)).toBeNull();
	expect(habitsDone([water, swim], before)).toBeNull();
	expect(habitsDone([], weeks)).toBeNull();
	expect(budgetAverage(screen, before)).toBeNull();
	expect(budgetAverage(coffees, before)).toBeNull();
	expect(weeksInBudget([screen, coffees], before)).toBeNull();
	expect(weeksInBudget([], weeks)).toBeNull();
	expect(averageMood(moods(), weeks)).toBeNull();
	expect(daysCheckedIn(moods(), weeks, undefined)).toBeNull();
	expect(change(0.5, null)).toBeNull();
	expect(change(null, 0.5)).toBeNull();
	expect(change(0.75, 0.5)).toBe(0.25);
});
