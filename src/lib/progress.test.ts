import { expect, test } from 'vitest';
import { budgetProgress, daysDone, goalProgress, isActive, isDone } from './progress.ts';
import type { Tracker } from './tracker.ts';

function tracker(changes: Partial<Tracker>, amount = 1): Tracker {
	return {
		id: 1,
		name: '',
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
		...changes
	};
}

test('a tracker is active from its start until the day it’s archived', () => {
	const read = tracker({ archivedDay: '2026-07-20' });
	expect(
		['2026-07-05', '2026-07-06', '2026-07-19', '2026-07-20'].map((day) => isActive(read, day))
	).toEqual([false, true, true, false]);
});

test('a daily habit is done at the target that applied that day', () => {
	const water = tracker({
		targets: [
			{ fromDay: '2026-07-06', amount: 8 },
			{ fromDay: '2026-07-08', amount: 6 }
		]
	});
	const entries = new Map([
		['2026-07-06', 7],
		['2026-07-07', 8],
		['2026-07-08', 6]
	]);
	expect(isDone(water, entries, '2026-07-06')).toBe(false);
	expect(isDone(water, entries, '2026-07-09')).toBe(false);
	expect(daysDone(water, entries, '2026-07-06', '2026-07-12')).toBe(2);
});

test('a weekly habit is done on each day with something logged', () => {
	const swim = tracker({ period: 'week' }, 3);
	const entries = new Map([
		['2026-07-06', 1],
		['2026-07-07', 0]
	]);
	expect(isDone(swim, entries, '2026-07-06')).toBe(true);
	expect(isDone(swim, entries, '2026-07-07')).toBe(false);
});

test('budget totals start again at the turn of a day, week and month', () => {
	const entries = new Map([
		['2026-11-30', 100],
		['2026-12-27', 10], // a Sunday
		['2026-12-28', 20],
		['2026-12-31', 40],
		['2027-01-01', 80]
	]);
	const used = (period: 'day' | 'week' | 'month', day: string) =>
		budgetProgress(tracker({ rule: 'under', period }, 200), entries, day).used;

	expect([used('day', '2026-12-31'), used('day', '2027-01-01')]).toEqual([40, 80]);
	expect([used('week', '2026-12-27'), used('week', '2026-12-28')]).toEqual([10, 20]);
	expect(used('week', '2027-01-01')).toBe(140);
	expect([used('month', '2026-12-31'), used('month', '2027-01-01')]).toEqual([70, 80]);
});

test('the even pace of a budget is the part of the period that has passed', () => {
	const pace = (period: 'day' | 'week' | 'month', day: string) =>
		budgetProgress(tracker({ rule: 'under', period }), new Map(), day).pace;
	expect(pace('day', '2026-12-25')).toBeNull();
	expect(pace('week', '2026-12-25')).toBeCloseTo(5 / 7);
	expect(pace('month', '2026-12-25')).toBeCloseTo(25 / 31);
});

test('decimals add up', () => {
	const entries = new Map([
		['2026-12-01', 0.1],
		['2026-12-02', 0.2]
	]);
	expect(budgetProgress(tracker({ period: 'month' }), entries, '2026-12-02').used).toBe(0.3);
});

test('a goal counts everything since its start, up to that day', () => {
	const books = tracker({ rule: 'reach', period: null, dueDay: '2026-07-26' }, 5);
	const entries = new Map([
		['2026-07-07', 1],
		['2026-07-11', 1],
		['2026-07-12', 1]
	]);
	expect(goalProgress(books, entries, '2026-07-11')).toEqual({
		reached: 2,
		target: 5,
		share: 0.4,
		pace: 0.25,
		daysLeft: 15,
		nextStep: null
	});
	expect(goalProgress(books, entries, '2026-07-28')).toMatchObject({ pace: 1, daysLeft: -2 });
	expect(goalProgress({ ...books, dueDay: null }, entries, '2026-07-11').pace).toBeNull();
});

test('a goal about a number has the last one, and how much of the way that is', () => {
	const weight = tracker({ rule: 'reach', period: null, start: 190 }, 175);
	const entries = new Map([
		['2026-07-12', 192],
		['2026-07-10', 184],
		['2026-07-07', 187]
	]);
	const at = (day: string) => {
		const { reached, share } = goalProgress(weight, entries, day);
		return [reached, share];
	};
	expect(at('2026-07-06')).toEqual([null, 0]);
	expect(at('2026-07-08')).toEqual([187, 0.2]);
	expect(at('2026-07-11')).toEqual([184, 0.4]);
	// Above the start isn't less than nothing.
	expect(at('2026-07-12')).toEqual([192, 0]);
	const up = { ...weight, start: 10, targets: [{ fromDay: '2026-07-06', amount: 210 }] };
	expect(goalProgress(up, new Map([['2026-07-07', 60]]), '2026-07-08').share).toBe(0.25);
});

test('a goal with steps counts the finished ones', () => {
	const steps = [
		{ id: 1, name: 'Run 2K', dueDay: null, finishedDay: '2026-07-10' },
		{ id: 2, name: 'Run 4K', dueDay: null, finishedDay: '2026-07-12' },
		{ id: 3, name: 'Run 6K', dueDay: null, finishedDay: null }
	];
	const run = tracker({ rule: 'reach', period: null, targets: [], steps });
	expect(goalProgress(run, new Map(), '2026-07-11')).toMatchObject({ reached: 1, target: 3 });
	expect(goalProgress(run, new Map(), '2026-07-12')).toMatchObject({
		reached: 2,
		nextStep: steps[2]
	});
});
