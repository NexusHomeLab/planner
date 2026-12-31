import { expect, test } from 'vitest';
import {
	describe,
	formatAmount,
	formatNear,
	formatPart,
	formatPeriod,
	formatShortAmount,
	formatShortMonth,
	formatSlot,
	formatSource,
	formatTime,
	formatWeek,
	formatWeekday,
	formatMonths,
	goalAmounts,
	goalStatus
} from './format.ts';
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

test.each([
	[8.1, 'hours', '8.1'],
	[7300, 'steps', '7,300'],
	[10400, 'steps', '10.4K'],
	[14, '$', '$14'],
	[4.55, '$', '$4.6'],
	[120.5, '$', '$121']
])('%d in %j is %s in a small box', (amount, unit, text) => {
	expect(formatShortAmount(amount, unit)).toBe(text);
});

test('a week is written with its months', () => {
	expect(formatWeek('2026-12-28', '2027-01-03')).toBe('28 December to 3 January');
	expect(formatWeek('2026-12-07', '2026-12-13')).toBe('7 to 13 December');
});

test('a month is written short, with its year', () => {
	expect(formatShortMonth('2026-12-25')).toBe('Dec 2026');
	expect(formatShortMonth('2027-01-01')).toBe('Jan 2027');
});

test('a day is written with its weekday', () => {
	expect(formatWeekday('2026-12-25')).toBe('Friday 25 December');
});

test.each([
	['2026-12-29', '29 December'],
	['2027-11-24', '24 November'],
	['2027-11-25', '25 November 2027'],
	['2026-02-02', '2 February'],
	['2026-02-01', '1 February 2026']
])('on 29 December 2026, %s is written as %s', (day, text) => {
	expect(formatNear(day, '2026-12-29')).toBe(text);
});

test('a moment is written as it is where the person is', () => {
	const time = Date.parse('2026-12-25T23:30:00Z');
	expect(formatTime(time, 'Europe/Paris')).toBe('26 December 2026 at 00:30');
});

test('where an amount came from has a date only when that isn’t the day itself', () => {
	const source = { name: 'iPhone', time: Date.parse('2026-12-25T06:05:00Z') };
	expect(formatSource(source, '2026-12-25', 'Europe/Paris')).toBe('from iPhone at 7:05');
	expect(formatSource(source, '2026-12-24', 'Europe/Paris')).toBe(
		'from iPhone on 25 December at 7:05'
	);
});

test('an open time is in the person’s time zone', () => {
	const slot = { start: Date.UTC(2026, 6, 8, 7, 5), end: Date.UTC(2026, 6, 8, 22) };
	expect(formatSlot(slot, 'UTC')).toBe('7:05 to 22:00');
	expect(formatSlot(slot, 'Europe/Paris')).toBe('9:05 to 0:00');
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
	area: '',
	start: null,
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
		{ ...target(175), rule: 'reach', period: null, unit: 'lb', start: 190 },
		'From 190 lb to 175 lb'
	],
	[
		{
			rule: 'reach',
			period: null,
			dueDay: '2027-03-28',
			targets: [],
			steps: [{ id: 1, name: 'Run 2K', dueDay: null, finishedDay: null }]
		},
		'Reach 1 step by 28 March 2027'
	]
])('describes %j as %s', (changes, text) => {
	expect(describe({ ...tracker, ...changes }, '2026-07-06')).toBe(text);
});

test.each([
	[
		{ reached: 3, target: 5, unit: '', daysLeft: 93, reachedBy: 'steps' },
		'60%',
		'3 of 5 steps, 93 days left'
	],
	[
		{ reached: 0, target: 1, unit: '', daysLeft: 1, reachedBy: 'steps' },
		'0%',
		'0 of 1 step, 1 day left'
	],
	[
		{ reached: 2500, target: 2000, unit: '$', daysLeft: 0, reachedBy: 'total' },
		'100%',
		'$2,500 of $2,000, due today'
	],
	[
		{ reached: 4.99, target: 5, unit: 'books', daysLeft: -2, reachedBy: 'total' },
		'99%',
		'4.99 of 5 books, due 2 days ago'
	],
	[
		{ reached: 1, target: 3, unit: 'trips', daysLeft: null, reachedBy: 'total' },
		'33%',
		'1 of 3 trips'
	]
] as const)('%j is %s, %s', (goal, headline, detail) => {
	expect(
		goalStatus(
			{ ...goal, start: null, share: goal.reached / goal.target, fell: null },
			'2026-12-31'
		)
	).toEqual({ headline, detail });
});

test('months have a year each if it isn’t the same one', () => {
	expect(formatMonths('2026-08-03', '2026-12-31')).toBe('August to December 2026');
	expect(formatMonths('2025-12-29', '2026-12-31')).toBe('December 2025 to December 2026');
	expect(formatMonths('2026-08-03', '2026-08-31')).toBe('August 2026');
});

test('a goal about a number says where it is, and from where to where', () => {
	const goal = { target: 175, unit: 'lb', start: 190, reachedBy: 'number' } as const;
	expect(goalAmounts({ ...goal, reached: 184.5 })).toBe('184.5 lb, from 190 lb to 175 lb');
	expect(goalAmounts({ ...goal, reached: null })).toBe('Nothing measured, from 190 lb to 175 lb');
});

test('a goal that fell has no days left', () => {
	const goal = {
		reached: 1,
		target: 4,
		unit: '',
		daysLeft: 60,
		reachedBy: 'steps',
		fell: '2026-12-08',
		start: null,
		share: 0.25
	} as const;
	expect(goalStatus(goal, '2026-12-31').detail).toBe('1 of 4 steps, fell on 8 December');
});

test('periods and their parts have names', () => {
	expect(formatPeriod('2026-12-21', '2026-12-27', 'week')).toBe('21 to 27 December 2026');
	expect(formatPeriod('2026-12-28', '2027-01-03', 'week')).toBe('28 Dec to 3 January 2027');
	expect(formatPeriod('2026-12-01', '2026-12-31', 'month')).toBe('December 2026');
	expect(formatPeriod('2026-01-01', '2026-12-31', 'year')).toBe('2026');
	expect(formatPart('2026-12-25', '2026-12-25', 'day')).toBe('Fri');
	expect(formatPart('2026-12-07', '2026-12-13', 'week')).toBe('7–13');
	expect(formatPart('2026-11-01', '2026-11-01', 'week')).toBe('1');
	expect(formatPart('2026-12-01', '2026-12-31', 'month')).toBe('Dec');
});
