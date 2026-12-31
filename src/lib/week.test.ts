import { expect, test } from 'vitest';
import type { Tracked } from './review.ts';
import type { Tracker } from './tracker.ts';
import { budgetWeek, habitWeek, inWeek, weekDays, weekOf } from './week.ts';

const days = weekOf('2026-07-15');
const today = '2026-07-16';

function tracked(tracker: Partial<Tracker>, entries: Record<string, number> = {}): Tracked {
	return {
		tracker: {
			...{ id: 1, name: 'Walk', unit: 'km', rule: 'at_least', period: 'day', dueDay: null },
			...{
				startDay: '2026-07-01',
				archivedDay: null,
				area: '',
				start: null,
				missingIsZero: false,
				steps: []
			},
			targets: [{ fromDay: '2026-07-01', amount: 5 }],
			...tracker
		},
		entries: new Map(Object.entries(entries))
	};
}
const states = (habit: Tracked) => weekDays(habit, days, today).map(({ state }) => state);

test('a week goes from Monday to Sunday', () => {
	expect(days[0]).toBe('2026-07-13');
	expect(days[6]).toBe('2026-07-19');
	expect(weekOf('2026-07-19')).toEqual(days);
	expect(weekOf('2026-07-13')).toEqual(days);
});

test('a day that isn’t logged is neither met nor missed', () => {
	const walk = tracked({}, { '2026-07-13': 5, '2026-07-14': 0 });
	expect(states(walk)).toEqual(['met', 'unmet', 'none', 'none', 'later', 'later', 'later']);
	expect(habitWeek(walk, days, today)).toEqual({
		...{ done: 1, target: 7, weekly: false, average: 2.5 }
	});
	expect(habitWeek(tracked({}), days, today)).toMatchObject({ done: 0, average: null });
});

test('days before a habit started or after it was archived don’t count', () => {
	const started = tracked({ startDay: '2026-07-15' }, { '2026-07-15': 6 });
	expect(states(started).slice(0, 4)).toEqual(['unused', 'unused', 'met', 'none']);
	expect(habitWeek(started, days, today)).toMatchObject({ done: 1, target: 5 });
	const archived = tracked({ archivedDay: '2026-07-15' }, { '2026-07-13': 6 });
	expect(states(archived).slice(0, 4)).toEqual(['met', 'none', 'unused', 'unused']);
	expect(habitWeek(archived, days, today)).toMatchObject({ done: 1, target: 2 });

	expect(inWeek(started, days, today)).toBe(true);
	expect(inWeek(tracked({ startDay: '2026-07-17' }), days, today)).toBe(false);
	expect(inWeek(tracked({ archivedDay: '2026-07-13' }), days, today)).toBe(false);
});

test('a weekly habit counts its days', () => {
	const targets = [{ fromDay: '2026-07-01', amount: 2 }];
	const swim = tracked({ period: 'week', unit: '', targets }, { '2026-07-13': 1, '2026-07-12': 1 });
	expect(habitWeek(swim, days, today)).toMatchObject({ done: 1, target: 2, weekly: true });
});

test('a day of a weekly budget is met while there’s something left', () => {
	const rule = 'under' as const;
	const entries = { '2026-07-12': 9, '2026-07-13': 3, '2026-07-14': 2, '2026-07-16': 1 };
	const week = tracked({ rule, period: 'week' }, entries);
	expect(states(week).slice(0, 4)).toEqual(['met', 'met', 'none', 'unmet']);
	expect(budgetWeek(week, days, today)).toMatchObject({ used: 6, limit: 5, inWeek: 6 });
	const day = tracked({ rule, missingIsZero: true }, entries);
	expect(states(day).slice(0, 4)).toEqual(['met', 'met', 'met', 'met']);
	expect(weekDays(day, days, today)[2].amount).toBe(0);
	expect(budgetWeek(day, days, today)).toMatchObject({ used: 1, limit: 5, inWeek: 6 });
});
