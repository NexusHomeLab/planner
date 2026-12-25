import { expect, test } from 'vitest';
import { localDay } from './day.ts';

test('the same moment can be a different day in another time zone', () => {
	const instant = new Date('2027-01-01T03:00:00Z');
	expect(localDay(instant, 'America/New_York')).toBe('2026-12-31');
	expect(localDay(instant, 'Europe/Paris')).toBe('2027-01-01');
});

test('the day changes exactly at local midnight', () => {
	expect(localDay(new Date('2026-07-06T03:59:59Z'), 'America/New_York')).toBe('2026-07-05');
	expect(localDay(new Date('2026-07-06T04:00:00Z'), 'America/New_York')).toBe('2026-07-06');
});
