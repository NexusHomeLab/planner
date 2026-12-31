import { expect, test } from 'vitest';
import { isMissing } from './missing.ts';
import type { Tracker } from './tracker.ts';

/** A Monday. */
const today = '2026-12-28';
const none = new Map<string, number>();
const tracker = (changes: Partial<Tracker>, amount = 1): Tracker => ({
	...{ id: 1, name: '', unit: '', rule: 'at_least', period: 'day', startDay: '2026-12-01' },
	...{ dueDay: null, area: '', archivedDay: null, start: null, missingIsZero: false, steps: [] },
	targets: [{ fromDay: '2026-12-01', amount }],
	...changes
});

test('a habit or a budget without an entry is missing, also when a 0 would not be', () => {
	for (const rule of ['at_least', 'under'] as const) {
		expect(isMissing(tracker({ rule }), none, today)).toBe(true);
		expect(isMissing(tracker({ rule }), new Map([['2026-12-27', 0]]), today)).toBe(false);
	}
	expect(isMissing(tracker({ rule: 'under', period: 'month' }), none, today)).toBe(true);
	expect(isMissing(tracker({ rule: 'under', missingIsZero: true }), none, today)).toBe(false);
	expect(isMissing(tracker({ rule: 'reach', period: null }), none, today)).toBe(false);
});

test('only what was in use yesterday is missing', () => {
	expect(isMissing(tracker({ startDay: '2026-12-27' }), none, today)).toBe(true);
	expect(isMissing(tracker({ startDay: today }), none, today)).toBe(false);
	expect(isMissing(tracker({ archivedDay: today }), none, today)).toBe(true);
	expect(isMissing(tracker({ archivedDay: '2026-12-27' }), none, today)).toBe(false);
});

test('a weekly habit is only asked for when a week without enough days has ended', () => {
	const swim = tracker({ period: 'week' }, 2);
	const once = new Map([['2026-12-22', 1]]);
	expect(isMissing(swim, once, today)).toBe(true);
	expect(isMissing(swim, once, '2026-12-27')).toBe(false);
	expect(isMissing(swim, once, '2026-12-29')).toBe(false);
	expect(isMissing(swim, new Map([...once, ['2026-12-24', 1]]), today)).toBe(false);
});
