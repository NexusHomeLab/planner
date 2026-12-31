import { expect, test } from 'vitest';
import { addDays, daysFrom } from './day.ts';
import type { Tracked } from './review.ts';
import { habitGrid, shareByWeekday, streaks, weeksMet } from './streak.ts';
import type { Tracker } from './tracker.ts';

// A Wednesday.
const today = '2027-01-13';

function tracked(tracker: Partial<Tracker>, entries: [string, number][] = [], amount = 1): Tracked {
	const startDay = tracker.startDay ?? '2026-12-01';
	return {
		tracker: {
			...{ id: 1, name: 'Read', unit: '', rule: 'at_least', period: 'day', dueDay: null },
			...{ startDay, archivedDay: null, area: '', start: null, missingIsZero: false, steps: [] },
			targets: [{ fromDay: startDay, amount }],
			...tracker
		},
		entries: new Map(entries)
	};
}
const on = (first: string, last: string, amount = 1) =>
	daysFrom(first, last).map((day): [string, number] => [day, amount]);
const at = (habit: Tracked, until = today) => streaks(habit, until, today);

test('a streak is the days in a row, also across a new year', () => {
	const read = tracked({}, on('2026-12-28', today));
	expect(at(read)).toEqual({
		current: 17,
		best: { length: 17, first: '2026-12-28', last: today }
	});
});

test('today only ends a streak once it’s over', () => {
	const read = tracked({}, on('2027-01-10', '2027-01-12'));
	expect(at(read).current).toBe(3);
	// The same day, seen a day later.
	expect(streaks(read, today, addDays(today, 1)).current).toBe(0);
	expect(streaks(read, addDays(today, 1), addDays(today, 1)).current).toBe(0);
	// Below the target isn't done either, but the day isn't over.
	expect(at(tracked({}, [...on('2027-01-10', '2027-01-12', 8), [today, 3]], 8)).current).toBe(3);
});

test('an earlier day has the streak as it was then', () => {
	const read = tracked({}, on('2027-01-01', '2027-01-12'));
	expect(at(read, '2027-01-05')).toEqual({
		current: 5,
		best: { length: 5, first: '2027-01-01', last: '2027-01-05' }
	});
});

test('a day without an entry or below the target ends a streak, and filling it in repairs it', () => {
	const days = on('2027-01-01', today, 8);
	const without = days.filter(([day]) => day !== '2027-01-09');
	const best = { length: 8, first: '2027-01-01', last: '2027-01-08' };
	expect(at(tracked({}, without, 8))).toEqual({ current: 4, best });
	expect(at(tracked({}, [...without, ['2027-01-09', 7]], 8))).toEqual({ current: 4, best });
	expect(at(tracked({}, [...without, ['2027-01-09', 8]], 8)).current).toBe(13);
});

test('each day keeps the target it had', () => {
	const targets = [
		{ fromDay: '2026-12-01', amount: 5 },
		{ fromDay: '2027-01-11', amount: 10 }
	];
	const walk = (last: number) =>
		tracked({ targets }, [...on('2027-01-08', '2027-01-10', 5), ...on('2027-01-11', today, last)]);
	expect(at(walk(10)).current).toBe(6);
	expect(at(walk(5)).current).toBe(0);
});

test('a habit that started today', () => {
	expect(at(tracked({ startDay: today }))).toEqual({ current: 0, best: null });
	expect(at(tracked({ startDay: today }, [[today, 1]]))).toEqual({
		current: 1,
		best: { length: 1, first: today, last: today }
	});
	// What was logged before it started doesn't count.
	expect(at(tracked({ startDay: today }, on('2027-01-10', today))).current).toBe(1);
});

test('of two equally long streaks the last one is the best', () => {
	const read = tracked({}, [...on('2027-01-01', '2027-01-03'), ...on('2027-01-06', '2027-01-08')]);
	expect(at(read)).toEqual({
		current: 0,
		best: { length: 3, first: '2027-01-06', last: '2027-01-08' }
	});
});

test('a weekly habit counts weeks that met the target', () => {
	const weekly = { period: 'week', startDay: '2026-12-23' } as const;
	// Two days in each week from 21 December, and one so far in this one.
	const days: [string, number][] = [
		...['2026-12-23', '2026-12-27', '2026-12-29', '2027-01-02', '2027-01-04', '2027-01-10'],
		'2027-01-12'
	].map((day) => [day, 30]);
	const swim = tracked(weekly, days, 2);
	expect(at(swim)).toEqual({
		current: 3,
		best: { length: 3, first: '2026-12-23', last: '2027-01-10' }
	});
	expect(weeksMet(swim, today, today)).toEqual({ met: 3, of: 3 });

	const more = tracked(weekly, [...days, [today, 30]], 2);
	expect(at(more)).toEqual({
		current: 4,
		best: { length: 4, first: '2026-12-23', last: today }
	});
	expect(weeksMet(more, today, today)).toEqual({ met: 4, of: 4 });

	// The week of the 4th was one short.
	const missed = tracked(
		weekly,
		days.filter(([day]) => day !== '2027-01-10'),
		2
	);
	expect(at(missed).current).toBe(0);
	expect(weeksMet(missed, today, today)).toEqual({ met: 2, of: 3 });
	// On that Wednesday it could still be met, and on Sunday evening it was over.
	expect(at(missed, '2027-01-06').current).toBe(2);
	expect(at(missed, '2027-01-10').current).toBe(0);
});

test('weeks met are those in the grid', () => {
	const swim = tracked({ period: 'week', startDay: '2025-01-01' }, on('2025-01-01', today));
	expect(weeksMet(swim, today, today)).toEqual({ met: 53, of: 53 });
});

test('the share of each day of the week, since the habit started', () => {
	// Started on a Saturday.
	const read = tracked({ startDay: '2027-01-02' }, [
		['2027-01-02', 1],
		['2027-01-04', 1],
		['2027-01-11', 1]
	]);
	expect(shareByWeekday(read, today)).toEqual([1, 0, 0, 0, 0, 1 / 2, 0]);
	expect(shareByWeekday(read, '2027-01-04')).toEqual([1, null, null, null, null, 1, 0]);
});

test('the grid is a year of weeks, with how much of the target was logged', () => {
	const water = tracked(
		{ startDay: '2027-01-05', unit: 'glasses' },
		[
			['2027-01-05', 9],
			['2027-01-06', 6],
			['2027-01-07', 0]
		],
		8
	);
	const grid = habitGrid(water, today, today);
	expect(grid).toHaveLength(53);
	expect(grid[0].days[0].day).toBe('2026-01-12');
	expect(grid[52].days[6].day).toBe('2027-01-17');
	expect(grid[51].days.map(({ state }) => state)).toEqual([
		...['unused', 'met', 'unmet', 'unmet', 'none', 'none', 'none']
	]);
	expect(grid[51].days.map(({ share }) => share)).toEqual([0, 1, 0.75, 0, 0, 0, 0]);
	expect(grid[52].days.map(({ state }) => state)).toEqual([
		...['none', 'none', 'none', 'later', 'later', 'later', 'later']
	]);
	expect(grid.some(({ met }) => met)).toBe(false);

	const swim = tracked({ period: 'week' }, [
		['2027-01-05', 30],
		['2027-01-08', 0]
	]);
	expect(
		habitGrid(swim, today, today)
			.map(({ met }) => met)
			.indexOf(true)
	).toBe(51);
	expect(habitGrid(swim, '2027-01-08', today)[52].met).toBe(true);
});
