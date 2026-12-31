import { expect, test } from 'vitest';
import { addDays } from './day.ts';
import type { Mood } from './mood.ts';
import {
	averageMood,
	budgetAverage,
	change,
	daysCheckedIn,
	feelingReview,
	habitAverage,
	habitNeeded,
	habitsDone,
	habitShare,
	hasAmounts,
	isPartWithin,
	isWithin,
	moodByWeekday,
	moodCounts,
	moodDifferences,
	onTrack,
	partsOf,
	spanAround,
	spanBefore,
	withinBudget,
	type Span,
	type Tracked
} from './review.ts';
import type { Tracker } from './tracker.ts';

const today = '2026-07-22'; // a Wednesday
const span = (first: string, last: string, size: Span['size'], until = last): Span => ({
	first,
	last,
	until,
	size
});
const firstWeek = span('2026-07-06', '2026-07-12', 'week');
const secondWeek = span('2026-07-13', '2026-07-19', 'week');
const both = span('2026-07-06', '2026-07-19', 'month');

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
		area: '',
		start: null,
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
 * Screen, 170 min  | 30 60 90      | 70 80         | 180, then 150: 330 / 2 = 165 a week. Within in 1 of 2
 *   a week         |               |               |
 * Coffees, 2 a day | 7             | 21            | missing is zero: 28 / 14 = 2 a day. Within on 12 of 14
 * Mood             | 4 2           | 3             | average 9 / 3 = 3, on 3 of 14 days
 */
const water = tracked({ amount: 8 }, { 6: 8, 7: 8, 8: 5, 9: 8, 11: 9, 12: 8, 13: 8, 14: 8, 15: 8 });
const swim = tracked({ amount: 3, period: 'week' }, { 6: 1, 7: 1, 8: 1, 9: 1, 13: 1 });
const screen = tracked(
	{ amount: 170, rule: 'under', period: 'week' },
	{ 6: 30, 7: 60, 8: 90, 13: 70, 14: 80 }
);
const coffees = tracked({ amount: 2, rule: 'under', missingIsZero: true }, { 6: 7, 13: 21 });

test('the example worked out by hand', () => {
	expect(habitShare(water, both)).toBeCloseTo(8 / 14);
	expect(habitShare(swim, both)).toBeCloseTo(4 / 6);
	expect(habitsDone([water, swim], both)).toBeCloseTo((8 / 14 + 4 / 6) / 2);
	expect(budgetAverage(screen, both)).toEqual({ used: 165, limit: 170 });
	expect(budgetAverage(coffees, both)).toEqual({ used: 2, limit: 2 });
	expect(withinBudget([screen, coffees], both)).toBeCloseTo((1 / 2 + 12 / 14) / 2);
	const logged = moods(['2026-07-06', 4], ['2026-07-07', 2], ['2026-07-13', 3]);
	expect(averageMood(logged, both)).toBe(3);
	expect(daysCheckedIn(logged, both, '2026-07-01')).toBeCloseTo(3 / 14);
	expect(moodCounts(logged, both)).toEqual([0, 1, 1, 1, 0, 0, 0, 0, 0, 0]);
	// Mondays had 4 and 3, Tuesday had 2.
	expect(moodByWeekday(logged, both)).toEqual([3.5, 2, null, null, null, null, null]);
});

test('days before the first mood don’t count as missed', () => {
	const week = Array.from({ length: 7 }, (_, i) => addDays('2026-07-13', i));
	const every = moods(...week.map((day): [string, number] => [day, 4]));
	expect(daysCheckedIn(every, both, week[0])).toBe(1);
	expect(daysCheckedIn(moods([week[2], 4]), both, week[2])).toBeCloseTo(1 / 5);
	// There's nothing to compare with before that.
	expect(daysCheckedIn(every, firstWeek, week[0])).toBeNull();
});

test('rule 1: a period counts up to today', () => {
	expect(spanAround(today, 'week', today)).toEqual(span('2026-07-20', '2026-07-26', 'week', today));
	expect(spanAround('2026-07-14', 'week', today)).toEqual(secondWeek);
	expect(spanAround(today, 'year', today)).toEqual(span('2026-01-01', '2026-12-31', 'year', today));
	const parts = partsOf(spanAround(today, 'month', today), 'month');
	expect(
		parts.map(({ first, last, until }) => [first, last, until].map((day) => day.slice(8)))
	).toEqual([
		['01', '05', '05'],
		['06', '12', '12'],
		['13', '19', '19'],
		['20', '26', '22'],
		['27', '31', '22'] // hasn't come yet
	]);
	expect(habitShare(water, parts[4])).toBeNull();
	expect(budgetAverage(coffees, parts[4])).toBeNull();
});

test('rule 2: it’s compared with as many days of the period before', () => {
	const before = (day: string, view: 'week' | 'month' | 'year', now = today) =>
		spanBefore(spanAround(day, view, now), view);
	expect(before(today, 'week')).toEqual(span('2026-07-13', '2026-07-19', 'week', '2026-07-15'));
	expect(before(today, 'month')).toEqual(span('2026-06-01', '2026-06-30', 'month', '2026-06-22'));
	expect(before(today, 'year')).toEqual(span('2025-01-01', '2025-12-31', 'year', '2025-07-22'));
	expect(before('2026-03-30', 'month', '2026-03-30').until).toBe('2026-02-28');
	// One that's over is compared with all of the one before, also when that's longer.
	expect(before('2026-06-10', 'month')).toEqual(span('2026-05-01', '2026-05-31', 'month'));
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
	expect(withinBudget([budget], firstWeek)).toBe(0);
	expect(withinBudget([budget], secondWeek)).toBe(1);
	expect(budgetAverage(budget, both)).toEqual({ used: 15, limit: 15 });
});

test('rule 5: only days between the start and archiving count', () => {
	const habit = tracked(
		{ amount: 1, startDay: '2026-07-09', archivedDay: '2026-07-14' },
		{ 9: 1, 10: 1, 13: 1 }
	);
	expect(habitShare(habit, both)).toBeCloseTo(3 / 5); // 9 to 13 July
	const weekly = tracked({ amount: 5, period: 'week', startDay: '2026-07-11' }, { 11: 1 });
	expect(habitShare(weekly, firstWeek)).toBeCloseTo(1 / ((5 * 2) / 7)); // only two days were left
	const budget = tracked(
		{ amount: 1, rule: 'under', missingIsZero: true, startDay: '2026-07-11' },
		{ 11: 4 }
	);
	expect(budgetAverage(budget, firstWeek)?.used).toBe(2);
});

test('rule 6: a week never counts for more than all of it', () => {
	const every = tracked({ amount: 3, period: 'week' }, { 6: 1, 7: 1, 8: 1, 9: 1, 10: 1, 11: 1 });
	expect(habitShare(every, firstWeek)).toBe(1);
	expect(habitShare(every, both)).toBe(0.5); // three extra days don't make up for the next week
	// By Wednesday it asks for 3 of the 7 days' share.
	expect(habitShare(swim, { ...secondWeek, until: '2026-07-15' })).toBeCloseTo(1 / (9 / 7));
});

test('a day or week is over from when the budget’s own period is', () => {
	const monthly = tracked(
		{ amount: 300, rule: 'under', period: 'month' },
		{ 1: 200, 9: 100, 15: 1 }
	);
	const weeks = partsOf(spanAround('2026-07-31', 'month', '2026-07-31'), 'month');
	expect(weeks.map((week) => isPartWithin(monthly, week))).toEqual([
		true,
		true,
		false,
		false,
		false
	]);
	const weekly = tracked({ amount: 70, rule: 'under', period: 'week' }, { 6: 60, 8: 20, 13: 5 });
	const days = [...partsOf(firstWeek, 'week'), ...partsOf(secondWeek, 'week')];
	expect(days.map((day) => isPartWithin(weekly, day)).indexOf(false)).toBe(2);
	expect(isPartWithin(weekly, days[7])).toBe(true);
	// One that's as long as the budget's period is compared with its own limit.
	expect(isPartWithin(weekly, firstWeek)).toBe(false);
	expect(isPartWithin(weekly, secondWeek)).toBe(true);
});

test('rule 7: a budget is compared over its own days, weeks or months', () => {
	const weekly = tracked({ amount: 70, rule: 'under', period: 'week' }, { 6: 50, 20: 60 });
	// Halfway through a week the limit is for all of it, as on Today.
	expect(budgetAverage(weekly, spanAround(today, 'week', today))).toEqual({ used: 60, limit: 70 });
	const late = tracked({ amount: 70, rule: 'under', period: 'week', startDay: today }, { 22: 60 });
	expect(budgetAverage(late, spanAround(today, 'week', today))).toEqual({ used: 60, limit: 70 });
	// The first week of July has 5 days, so its limit is 50. Exactly on the limit is within it.
	const july = spanAround('2026-07-01', 'month', '2026-07-05');
	const early = { rule: 'under', period: 'week', startDay: '2026-07-01' } as const;
	expect(withinBudget([tracked({ ...early, amount: 70 }, { 1: 50 })], july)).toBe(1);
	expect(withinBudget([tracked({ ...early, amount: 70 }, { 1: 51 })], july)).toBe(0);
	// A week says nothing about a limit for a month.
	const monthly = tracked({ amount: 300, rule: 'under', period: 'month' }, { 6: 200 });
	expect(budgetAverage(monthly, firstWeek)).toEqual({ used: 200, limit: null });
	expect(budgetAverage(monthly, secondWeek)).toBeNull();
	expect(withinBudget([monthly], firstWeek)).toBeNull();
	expect(budgetAverage(monthly, spanAround(today, 'month', today))).toEqual({
		used: 200,
		limit: 300
	});
	expect(isWithin({ used: (100 / 7) * 7, limit: 100 })).toBe(true);
});

test.each([
	['month', 5],
	['year', 8]
] as const)('rule 10: over a %s a mood difference needs %d days on both sides', (view, needed) => {
	const range = spanAround('2025-01-01', view, today);
	const start = range.first;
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
	const range = span('2026-06-22', '2026-07-19', 'month');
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

test('a feeling is counted and compared once there are enough days on both sides', () => {
	const range = span('2026-07-06', '2026-07-31', 'month');
	const before = span('2026-06-01', '2026-06-30', 'month');
	const calm = (days: number[], value: number, ...feelings: string[]) =>
		days.map((date): [string, Mood] => [
			`2026-07-${`${date}`.padStart(2, '0')}`,
			{ value, feelings, tags: [], note: '' }
		]);
	const logged = new Map([
		...calm([6, 7, 8, 9, 10], 7, 'Calm'),
		...calm([11, 12, 13], 4),
		...calm([14, 15], 4, 'Tired')
	]);
	// Done on 4 of the 5 calm days, and on 1 of the other 5.
	const walk = tracked({ name: 'Walk', amount: 1 }, { 6: 1, 7: 1, 8: 1, 9: 1, 11: 1, 20: 1 });
	// It started too late to have 5 calm days.
	const late = tracked({ name: 'Late', amount: 1, startDay: '2026-07-07' }, { 7: 1 });
	expect(feelingReview([late, walk], logged, range, before)).toEqual([
		{
			...{ name: 'Calm', days: 5, daysBefore: null },
			mood: { with: 7, without: 4 },
			habits: [{ name: 'Walk', with: 0.8, without: 0.2 }]
		},
		{ name: 'Tired', days: 2, daysBefore: null, mood: null, habits: [] }
	]);

	logged.delete('2026-07-15');
	logged.set('2026-06-02', { value: 5, feelings: ['Calm'], tags: [], note: '' });
	expect(feelingReview([walk], logged, range, before)).toEqual([
		{ name: 'Calm', days: 5, daysBefore: 1, mood: null, habits: [] },
		{ name: 'Tired', days: 1, daysBefore: 0, mood: null, habits: [] }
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
	const before = span('2026-06-22', '2026-07-05', 'month');
	expect(habitShare(water, before)).toBeNull();
	expect(habitsDone([water, swim], before)).toBeNull();
	expect(habitsDone([], both)).toBeNull();
	expect(budgetAverage(screen, before)).toBeNull();
	expect(budgetAverage(coffees, before)).toBeNull();
	expect(withinBudget([screen, coffees], before)).toBeNull();
	expect(withinBudget([], both)).toBeNull();
	expect(averageMood(moods(), both)).toBeNull();
	expect(daysCheckedIn(moods(), both, undefined)).toBeNull();
	expect(change(0.5, null)).toBeNull();
	expect(change(null, 0.5)).toBeNull();
	expect(change(0.75, 0.5)).toBe(0.25);
});

test('a habit’s average is over the days with an entry, and their own targets', () => {
	// 8 + 8 + 5 + 8 + 9 + 8 = 46 on 6 days. The 10th has no entry.
	expect(habitAverage(water, firstWeek)).toEqual({ logged: 46 / 6, target: 8, days: 6 });
	// An entry of 0 isn't a missing one.
	expect(habitAverage(tracked({ amount: 8 }, { 6: 8, 7: 0 }), firstWeek)?.logged).toBe(4);
	expect(habitAverage(tracked({ amount: 8 }, {}), firstWeek)).toBeNull();
	// The target went from 8 to 10 on the 8th. Days before the start don't count.
	const targets = [
		{ fromDay: '2026-07-06', amount: 8 },
		{ fromDay: '2026-07-08', amount: 10 }
	];
	const changed = tracked({ amount: 0, targets, startDay: '2026-07-07' }, { 6: 90, 7: 6, 8: 10 });
	expect(habitAverage(changed, firstWeek)).toEqual({ logged: 8, target: 9, days: 2 });
});

test('what’s needed from today brings the average to the target', () => {
	const week = spanAround(today, 'week', today);
	// 6 + 7 before today, then 8.6 on 5 days, is 56 on 7 days: 8 a day. Today's 1 isn't final.
	const behind = tracked({ amount: 8 }, { 20: 6, 21: 7, 22: 1 });
	expect(habitNeeded(behind, week, today)).toBeCloseTo(8.6);
	// A day without an entry isn't made up for: 6, then 8.4 on 5 days, is 48 on 6 days.
	expect(habitNeeded(tracked({ amount: 8 }, { 20: 6 }), week, today)).toBeCloseTo(8.4);
	expect(habitNeeded(tracked({ amount: 8 }, { 20: 90 }), week, today)).toBe(0);
	expect(habitNeeded(tracked({ amount: 8 }, { 22: 1 }), week, today)).toBeNull();
	expect(habitNeeded(water, secondWeek, today)).toBeNull();
	// On the last day only that day is left, and 18 is more than anyone could do.
	const sunday = '2026-07-26';
	const last = spanAround(sunday, 'week', sunday);
	expect(habitNeeded(behind, last, sunday)).toBeNull();
	// Up to one and a half times the target is still shown.
	expect(habitNeeded(tracked({ amount: 8 }, { 20: 4 }), last, sunday)).toBe(12);
	expect(habitNeeded(tracked({ amount: 8 }, { 20: 3.9 }), last, sunday)).toBeNull();
});

test('only a daily habit with a unit or a target other than 1 has amounts', () => {
	expect(hasAmounts(water.tracker)).toBe(true);
	expect(hasAmounts(tracked({ amount: 1, unit: 'pages' }, {}).tracker)).toBe(true);
	expect(hasAmounts(tracked({ amount: 1 }, {}).tracker)).toBe(false);
	expect(hasAmounts(swim.tracker)).toBe(false);
});
