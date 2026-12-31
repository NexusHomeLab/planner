import { addDays, daysBetween, periodAround } from './day.ts';
import { formatShortDay } from './format.ts';

/* Where things go in the chart of a goal. Everything is a percentage of it, so it fits any width. */

export interface Point {
	day: string;
	value: number;
}

const percent = (share: number) => Math.round(share * 10000) / 100;

/** At most six round numbers that go around `low` and `high`. */
export function scale(low: number, high: number): number[] {
	const range = high - low || 1;
	const size = 10 ** Math.floor(Math.log10(range / 5));
	const step = [1, 2, 2.5, 5, 10].map((times) => times * size).find((step) => range / step <= 5)!;
	const first = Math.floor(low / step + 1e-9);
	const last = Math.max(first + 1, Math.ceil(high / step - 1e-9));
	return Array.from({ length: last - first + 1 }, (_, i) =>
		Number(((first + i) * step).toFixed(4))
	);
}

/** The names below: up to four months, or the first and last day if there are fewer than two. */
export function dayMarks(first: string, last: string): { day: string; name: string }[] {
	const months: string[] = [];
	for (let day = addDays(periodAround(first, 'month')[1], 1); day <= last;) {
		months.push(day);
		day = addDays(periodAround(day, 'month')[1], 1);
	}
	if (months.length < 2) return [first, last].map((day) => ({ day, name: formatShortDay(day) }));
	const every = Math.ceil(months.length / 4);
	return months
		.filter((_, i) => i % every === 0)
		.map((day) => ({ day, name: formatShortDay(day).split(' ')[1] }));
}

/** Turns days and values into places in the chart. */
export function placesIn(first: string, last: string, ticks: number[]) {
	const [low, high] = [ticks[0], ticks.at(-1)!];
	const length = Math.max(1, daysBetween(first, last));
	const x = (day: string) => percent(daysBetween(first, day) / length);
	const y = (value: number) => percent((high - value) / (high - low));
	return { x, y };
}
