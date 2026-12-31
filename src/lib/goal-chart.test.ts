import { expect, test } from 'vitest';
import { dayMarks, placesIn, scale } from './goal-chart.ts';

test.each([
	[0, 10000, [0, 2000, 4000, 6000, 8000, 10000]],
	[0, 900, [0, 200, 400, 600, 800, 1000]],
	[0, 1, [0, 0.2, 0.4, 0.6, 0.8, 1]],
	[-50, 300, [-100, 0, 100, 200, 300]],
	[174.2, 190, [170, 175, 180, 185, 190]],
	[5, 5, [5, 5.2]]
])('the numbers from %d to %d are round', (low, high, numbers) => {
	expect(scale(low, high)).toEqual(numbers);
});

test('below there are months, or two days when it’s short', () => {
	const names = (first: string, last: string) => dayMarks(first, last).map(({ name }) => name);
	expect(names('2026-09-10', '2026-12-31')).toEqual(['Oct', 'Nov', 'Dec']);
	expect(names('2026-01-01', '2026-12-31')).toEqual(['Feb', 'May', 'Aug', 'Nov']);
	expect(names('2026-12-01', '2027-01-05')).toEqual(['1 Dec', '5 Jan']);
});

test('a place is a share of the time and of the numbers', () => {
	const { x, y } = placesIn('2026-12-01', '2026-12-11', [0, 100, 200]);
	expect([x('2026-12-01'), x('2026-12-06'), x('2026-12-11')]).toEqual([0, 50, 100]);
	expect([y(200), y(50), y(0)]).toEqual([0, 75, 100]);
	// On its first day there's only one place.
	expect(placesIn('2026-12-01', '2026-12-01', [0, 1]).x('2026-12-01')).toBe(0);
});
