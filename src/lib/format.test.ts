import { expect, test } from 'vitest';
import { describe, formatAmount, formatWeekday, formatTime } from './format.ts';
import type { Tracker } from './tracker.ts';

test.each([
	[2000, '$', '$2,000'],
	[12.5, '$', '$12.50'],
	[45, 'min', '45 min'],
	[205, 'min', '3 h 25 min'],
	[420, 'min', '7 h'],
	[59.9, 'min', '59.9 min'],
	[2100, 'cal', '2,100 cal'],
	[0.1 + 0.2, 'km', '0.3 km'],
	[1, '', '1']
])('%d in %j is %s', (amount, unit, text) => {
	expect(formatAmount(amount, unit)).toBe(text);
});

test('a day is written with its weekday', () => {
	expect(formatWeekday('2026-12-25')).toBe('Friday 25 December');
});

const tracker: Tracker = {
	id: 1,
	name: '',
	unit: '',
	rule: 'at_least',
	period: 'day',
	startDay: '2026-07-06',
	dueDay: null,
	archivedDay: null,
	missingIsZero: false,
	targets: [{ fromDay: '2026-07-06', amount: 1 }],
	steps: []
};
const target = (amount: number) => ({ targets: [{ fromDay: '2026-07-06', amount }] });

test.each<[Partial<Tracker>, string]>([
	[{}, 'Every day'],
	[{ ...target(8), unit: 'glasses' }, 'At least 8 glasses a day'],
	[{ ...target(3), period: 'week' }, '3 days a week'],
	[{ ...target(240), rule: 'under', period: 'month', unit: '$' }, 'Under $240 a month'],
	[{ ...target(5), rule: 'reach', period: null, unit: 'books' }, 'Reach 5 books'],
	[
		{
			rule: 'reach',
			period: null,
			dueDay: '2027-03-28',
			targets: [],
			steps: [{ id: 1, name: 'Run 2K', finishedDay: null }]
		},
		'Reach 1 step by 28 March 2027'
	]
])('describes %j as %s', (changes, text) => {
	expect(describe({ ...tracker, ...changes }, '2026-07-06')).toBe(text);
});

test('a time is written with AM or PM', () => {
	expect(formatTime('13:00')).toBe('1:00 PM');
	expect(formatTime('00:05')).toBe('12:05 AM');
});
