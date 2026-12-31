import { addDays, daysBetween, periodAround } from './day.ts';
import { isActive, isDone } from './progress.ts';
import type { Tracked } from './review.ts';
import { targetOn } from './tracker.ts';
import { weekDays, weekOf, type WeekDay } from './week.ts';

/** Days in a row that a daily habit was done, or weeks in a row that a weekly one met its target. */
export interface Streak {
	length: number;
	first: string;
	last: string;
}

const sizeOf = ({ tracker }: Tracked) => (tracker.period === 'week' ? 'week' : 'day');

/** The days up to `until` on which the habit was done, in order. */
const doneDays = ({ tracker, entries }: Tracked, until: string) =>
	[...entries.keys()]
		.filter((day) => day <= until && isActive(tracker, day) && isDone(tracker, entries, day))
		.sort();

/** The first day of each day or week that met the target, in order. */
function met(habit: Tracked, until: string): string[] {
	const days = doneDays(habit, until);
	if (sizeOf(habit) === 'day') return days;
	const weeks = new Map<string, number>();
	for (const day of days) {
		const [monday] = periodAround(day, 'week');
		weeks.set(monday, (weeks.get(monday) ?? 0) + 1);
	}
	return [...weeks].flatMap(([monday, count]) => {
		const sunday = addDays(monday, 6);
		return count >= targetOn(habit.tracker, sunday < until ? sunday : until) ? monday : [];
	});
}

/** The day or week that `until` is in, and whether it can still be done. */
function periodNow(habit: Tracked, until: string, today: string) {
	const [first, last] = periodAround(until, sizeOf(habit));
	return { first, last, isOpen: until === today || until < last };
}

/**
 * The streak that's still going on `until`, as a number of days or weeks, and the longest one up to then. A day or week
 * that isn't over never ends one. Of two that are equally long, the last one is the best.
 */
export function streaks(
	habit: Tracked,
	until: string,
	today: string
): { current: number; best: Streak | null } {
	const all: Streak[] = [];
	for (const first of met(habit, until)) {
		const last = periodAround(first, sizeOf(habit))[1];
		const before = all.at(-1);
		if (before && addDays(before.last, 1) === first) {
			before.last = last;
			before.length++;
		} else all.push({ length: 1, first, last });
	}
	const now = periodNow(habit, until, today);
	const latest = all.at(-1);
	const goesOn =
		latest && (latest.last === now.last || (now.isOpen && addDays(latest.last, 1) === now.first));
	const best = all.reduce<Streak | null>(
		(best, streak) => (best && best.length > streak.length ? best : streak),
		null
	);
	const { startDay } = habit.tracker;
	return {
		current: goesOn ? latest.length : 0,
		// The first and last week can be cut off.
		best: best && {
			length: best.length,
			first: best.first < startDay ? startDay : best.first,
			last: best.last > until ? until : best.last
		}
	};
}

/** How many weeks a grid has. It's a whole year, with the weeks that are cut off at both ends. */
export const weeksInGrid = 53;

/** How many of the last weeks met the target. This one is left out as long as it can still be met. */
export function weeksMet(habit: Tracked, until: string, today: string) {
	const now = periodNow(habit, until, today);
	const from = addDays(now.first, -7 * (weeksInGrid - 1));
	const weeks = met(habit, until).filter((monday) => monday >= from);
	const [start] = periodAround(habit.tracker.startDay, 'week');
	const possible = daysBetween(start > from ? start : from, now.first) / 7;
	return {
		met: weeks.length,
		of: possible + (now.isOpen && weeks.at(-1) !== now.first ? 0 : 1)
	};
}

/** The share of Mondays, Tuesdays and so on that the habit was done, from 0 to 1. Null for one that hasn't come yet. */
export function shareByWeekday(habit: Tracked, until: string): (number | null)[] {
	const done = doneDays(habit, until);
	const { startDay } = habit.tracker;
	return weekOf(startDay).map((weekday) => {
		const first = weekday < startDay ? addDays(weekday, 7) : weekday;
		if (first > until) return null;
		const count = Math.floor(daysBetween(first, until) / 7) + 1;
		return done.filter((day) => daysBetween(first, day) % 7 === 0).length / count;
	});
}

export interface GridDay extends WeekDay {
	/** How much of the day's target was logged, from 0 to 1. */
	share: number;
}

/** A year of days up to the week that `to` is in, by week. */
export function habitGrid(habit: Tracked, to: string, today: string) {
	const [monday] = periodAround(to, 'week');
	const isWeekly = sizeOf(habit) === 'week';
	const metWeeks = new Set(isWeekly ? met(habit, today) : []);
	return Array.from({ length: weeksInGrid }, (_, i) => {
		const days = weekOf(addDays(monday, (i + 1 - weeksInGrid) * 7));
		return {
			met: metWeeks.has(days[0]),
			days: weekDays(habit, days, today).map((box): GridDay => ({
				...box,
				share:
					box.state === 'met'
						? 1
						: isWeekly
							? 0
							: (box.amount ?? 0) / targetOn(habit.tracker, box.day)
			}))
		};
	});
}
