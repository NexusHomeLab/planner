import { addDays, daysBetween, periodAround } from './day.ts';

/** A part of a goal with an amount. */
export interface Milestone {
	amount: number;
	/** Null for a goal without a due day. */
	day: string | null;
}

/**
 * Equal parts of the target. With a due day there's one for each month from the start, for each week if that's less than
 * two months, or for each quarter if it's more than a year. Without one, there are four.
 */
export function milestones(startDay: string, dueDay: string | null, target: number): Milestone[] {
	const days = dueDay ? [...endsBetween(startDay, dueDay), dueDay] : [null, null, null, null];
	return days.map((day, i) => ({ amount: cents((target * (i + 1)) / days.length), day }));
}

/** The last day of every week, month or quarter, from the first day until the day before the last one. */
function endsBetween(first: string, last: string): string[] {
	const length = daysBetween(first, last);
	const ends: string[] = [];
	let end = periodAround(first, length < 60 ? 'week' : 'month')[1];
	while (end < last) {
		const quarter = Number(end.slice(5, 7)) % 3 === 0;
		if (length <= 366 || quarter) ends.push(end);
		end = periodAround(addDays(end, 1), length < 60 ? 'week' : 'month')[1];
	}
	return ends;
}

/** `count` days spread evenly from `first`, the last of them on `last`. */
export function spreadDays(first: string, last: string, count: number): string[] {
	const length = daysBetween(first, last);
	return Array.from({ length: count }, (_, i) =>
		addDays(first, Math.round((length * (i + 1)) / count))
	);
}

/**
 * How a goal with an amount compares to a steady pace from its first day to its due day. `pace` is how much of that time
 * has passed, from 0 to 1.
 */
export function steadyPace(reached: number, target: number, pace: number) {
	const exact = target * pace;
	/** Cents don't matter in a pace of hundreds. */
	const amount = exact >= 100 ? Math.round(exact) : cents(exact);
	return { amount, ahead: cents(reached - amount) };
}

/** Without the tiny errors of dividing decimals. */
const cents = (amount: number) => Math.round(amount * 100) / 100;
