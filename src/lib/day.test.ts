import { expect, test } from 'vitest';
import {
	addDays,
	daysBetween,
	localDay,
	parseDay,
	periodAround,
	weeksOfMonth,
	daysFrom
} from './day.ts';

test('the same moment can be a different day in another time zone', () => {
	const instant = new Date('2027-01-01T03:00:00Z');
	expect(localDay(instant, 'America/New_York')).toBe('2026-12-31');
	expect(localDay(instant, 'Europe/Paris')).toBe('2027-01-01');
});

test('the day changes exactly at local midnight', () => {
	expect(localDay(new Date('2026-07-06T03:59:59Z'), 'America/New_York')).toBe('2026-07-05');
	expect(localDay(new Date('2026-07-06T04:00:00Z'), 'America/New_York')).toBe('2026-07-06');
});

test('days are counted across months, leap days and clock changes', () => {
	expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
	expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
	expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
	expect(daysBetween('2026-12-25', '2027-03-28')).toBe(93);
});

test.each<[string, 'day' | 'week' | 'month', string, string]>([
	['2026-12-31', 'day', '2026-12-31', '2026-12-31'],
	['2026-12-27', 'week', '2026-12-21', '2026-12-27'], // a Sunday
	['2026-12-28', 'week', '2026-12-28', '2027-01-03'], // the Monday after it
	['2027-01-01', 'week', '2026-12-28', '2027-01-03'],
	['2026-12-31', 'month', '2026-12-01', '2026-12-31'],
	['2028-02-10', 'month', '2028-02-01', '2028-02-29']
])('%s is in the %s from %s to %s', (day, period, first, last) => {
	expect(periodAround(day, period)).toEqual([first, last]);
});

test('a month is shown in whole weeks from Monday to Sunday', () => {
	const december = weeksOfMonth('2026-12-25');
	expect([december.length, december[0], december.at(-1)]).toEqual([35, '2026-11-30', '2027-01-03']);
	// February 2027 starts on a Monday and ends on a Sunday.
	expect(weeksOfMonth('2027-02-10')).toHaveLength(28);
	expect(weeksOfMonth('2026-08-01')).toHaveLength(42);
});

test('only real dates are days', () => {
	expect(parseDay('2028-02-29')).toBe('2028-02-29');
	for (const value of ['2027-02-29', '2027-2-3', '', 'today', '2027-01-01T00:00:00Z']) {
		expect(parseDay(value)).toBeUndefined();
	}
});

test('days are listed from the first to the last', () => {
	expect(daysFrom('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
	expect(daysFrom('2026-07-06', '2026-07-06')).toEqual(['2026-07-06']);
	expect(daysFrom('2026-07-06', '2026-07-05')).toEqual([]);
});
