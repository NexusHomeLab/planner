import { expect, test } from 'vitest';
import { submittedDay } from './chosen-day.ts';

const today = '2026-12-30';
const yesterday = '2026-12-29';
const url = (query = '') => new URL('/' + query, 'http://localhost');
const form = (day?: string | Blob) => {
	const data = new FormData();
	if (day !== undefined) data.set('day', day);
	return data;
};

test('a submitted form uses the displayed day even after today has moved', () => {
	expect(submittedDay(url('?/set'), today, form(yesterday))).toBe(yesterday);
	expect(submittedDay(url('?/undo'), today, form(yesterday))).toBe(yesterday);
	expect(submittedDay(url('?/set'), today, form(today))).toBe(today);
});

test('explicit past day and old form addresses retain their day', () => {
	expect(submittedDay(url('?/set&day=' + yesterday), today, form(yesterday))).toBe(yesterday);
	expect(submittedDay(url('?/set&day=' + yesterday), today, form())).toBe(yesterday);
	expect(submittedDay(url('?/set'), today, form())).toBe(today);
});

test('invalid, future, ambiguous and non-text dates are refused', () => {
	for (const day of ['2026-12-31', '2026-02-30', '', new Blob(['2026-12-29'])]) {
		expect(() => submittedDay(url('?/set'), today, form(day))).toThrow();
	}
	expect(() => submittedDay(url('?/set&day=' + yesterday), today, form(today))).toThrow();
	expect(() => submittedDay(url('?/set&day=2999-01-01'), today, form(today))).toThrow();
});
