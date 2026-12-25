import { addDays, daysBetween, daysFrom, periodAround } from './day.ts';
import { moods as scale, type Mood } from './mood.ts';
import { daysDone, isActive, isDone, type Entries } from './progress.ts';
import { targetOn, type Tracker } from './tracker.ts';

/*
 * The rules for looking back over weeks. Wherever a result is null, there isn't enough to go on yet.
 */

/** The Monday and Sunday of a week. */
export type Week = [monday: string, sunday: string];
export type Moods = ReadonlyMap<string, Mood>;
export interface Tracked {
	tracker: Tracker;
	entries: Entries;
}

/** The last `count` weeks that are over on `today`, oldest first, or as many weeks before those. */
export function fullWeeks(today: string, count: number, before = false): Week[] {
	const [thisMonday] = periodAround(today, 'week');
	const first = addDays(thisMonday, -7 * count * (before ? 2 : 1));
	return Array.from({ length: count }, (_, i) => periodAround(addDays(first, i * 7), 'week'));
}

const daysIn = (weeks: Week[]) => weeks.flatMap(([monday, sunday]) => daysFrom(monday, sunday));

/** How much `now` is above `before`. */
export const change = (now: number | null, before: number | null) =>
	now === null || before === null ? null : now - before;

const average = (values: number[]) =>
	values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/**
 * How much of a habit was done, from 0 to 1. A daily habit counts every day it was in use. A weekly one
 * counts the days it asks for, and more than that in one week doesn't make up for another.
 */
export function habitShare({ tracker, entries }: Tracked, weeks: Week[]): number | null {
	let done = 0;
	let asked = 0;
	for (const week of weeks) {
		const days = daysFrom(...week).filter((day) => isActive(tracker, day));
		if (days.length === 0) continue;
		const doneDays = days.filter((day) => isDone(tracker, entries, day)).length;
		// In a week it started or was archived in, a habit can't ask for more days than there were.
		const wanted =
			tracker.period === 'week'
				? Math.min(targetOn(tracker, days.at(-1)!), days.length)
				: days.length;
		done += Math.min(doneDays, wanted);
		asked += wanted;
	}
	return asked ? done / asked : null;
}

/**
 * How well a habit has kept up over the 4 weeks up to and including `day`, or since it started. It's the days it was
 * done, divided by the days it asked for. Unlike `habitShare` it doesn't wait for full weeks, so a weekly
 * habit asks for an even part of its days each day.
 */
export function onTrack({ tracker, entries }: Tracked, day: string): number {
	const first = [addDays(day, -27), tracker.startDay].sort()[1];
	const asked =
		(daysBetween(first, day) + 1) * (tracker.period === 'week' ? targetOn(tracker, day) / 7 : 1);
	return daysDone(tracker, entries, first, day) / asked;
}

/** The average over habits, so each one counts the same. */
export const habitsDone = (habits: Tracked[], weeks: Week[]) =>
	average(habits.map((habit) => habitShare(habit, weeks)).filter((share) => share !== null));

/** How many days a limit is for. */
export const daysPer = { day: 1, week: 7, month: 30.4 } as const;

/**
 * A budget's average per day, and the average limit per day on the same days. Days without an entry
 * are left out, unless the budget counts them as zero.
 */
export function budgetAverage(
	{ tracker, entries }: Tracked,
	weeks: Week[]
): { used: number; limit: number } | null {
	const days = daysIn(weeks).filter(
		(day) => isActive(tracker, day) && (tracker.missingIsZero || entries.has(day))
	);
	const used = average(days.map((day) => entries.get(day) ?? 0));
	const limit = average(
		days.map((day) => targetOn(tracker, day) / daysPer[tracker.period ?? 'day'])
	);
	return used === null || limit === null ? null : { used, limit };
}

/** The small allowance is for the errors of dividing, not for the person. */
export const isWithin = ({ used, limit }: { used: number; limit: number }) => used <= limit + 1e-9;

/** The share of weeks, over all budgets, whose average was within the limit, from 0 to 1. */
export function weeksInBudget(budgets: Tracked[], weeks: Week[]): number | null {
	const results = budgets
		.flatMap((budget) => weeks.map((week) => budgetAverage(budget, [week])))
		.filter((result) => result !== null);
	return average(results.map((result) => Number(isWithin(result))));
}

const averageOn = (moods: Moods, days: string[]) =>
	average(days.flatMap((day) => moods.get(day)?.value ?? []));

/** From 1 to 10, over the days that have a mood. */
export const averageMood = (moods: Moods, weeks: Week[]) => averageOn(moods, daysIn(weeks));

/** How many days had each mood, from 1 to 10. */
export function moodCounts(moods: Moods, weeks: Week[]): number[] {
	const counts = scale.map(() => 0);
	for (const day of daysIn(weeks)) {
		const mood = moods.get(day);
		if (mood) counts[mood.value - 1]++;
	}
	return counts;
}

/** The average mood on each day of the week, from Monday to Sunday. */
export const moodByWeekday = (moods: Moods, weeks: Week[]) =>
	[0, 1, 2, 3, 4, 5, 6].map((index) =>
		averageOn(
			moods,
			weeks.map(([monday]) => addDays(monday, index))
		)
	);

/** The share of days that have a mood, from 0 to 1. Days before `firstDay`, the first mood ever, don't count. */
export function daysCheckedIn(
	moods: Moods,
	weeks: Week[],
	firstDay: string | undefined
): number | null {
	const days = daysIn(weeks).filter((day) => firstDay && day >= firstDay);
	const logged = days.filter((day) => moods.has(day)).length;
	return logged ? logged / days.length : null;
}

/** How many days with a mood there must be on both sides before a difference is shown. */
const neededDays = (weeks: Week[]) => (weeks.length > 4 ? 8 : 5);

export interface MoodDifference {
	name: string;
	/** The average mood on days with it, minus the average on days without it. Not a cause. */
	difference: number;
	daysWith: number;
	daysWithout: number;
}

/** For each habit and tag with enough days on both sides. The largest differences come first. */
export function moodDifferences(habits: Tracked[], moods: Moods, weeks: Week[]): MoodDifference[] {
	const days = daysIn(weeks).filter((day) => moods.has(day));
	const tags = new Set(days.flatMap((day) => moods.get(day)!.tags));
	const compare = (name: string, among: string[], isWith: (day: string) => boolean) => {
		const on = among.filter(isWith);
		const off = among.filter((day) => !isWith(day));
		if (Math.min(on.length, off.length) < neededDays(weeks)) return [];
		const difference = averageOn(moods, on)! - averageOn(moods, off)!;
		return [{ name, difference, daysWith: on.length, daysWithout: off.length }];
	};
	return [
		...habits.flatMap(({ tracker, entries }) =>
			compare(
				tracker.name,
				days.filter((day) => isActive(tracker, day)),
				(day) => isDone(tracker, entries, day)
			)
		),
		...[...tags].flatMap((tag) => compare(tag, days, (day) => moods.get(day)!.tags.includes(tag)))
	].sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
}

const bricksToFinish = 24;
const bricksToExtend = 12;

export interface Bricks {
	total: number;
	/** Buildings that are finished, extended or not. */
	finished: number;
	/** Bricks laid in what's being built now, and how many it needs. */
	laid: number;
	needed: number;
}

/** One brick for each day the habit was done, from its start up to `day`. */
export function bricks({ tracker, entries }: Tracked, day: string): Bricks {
	const total = daysDone(tracker, entries, tracker.startDay, day);
	const whole = bricksToFinish + bricksToExtend;
	const rest = total % whole;
	const extending = rest >= bricksToFinish;
	return {
		total,
		finished: Math.floor(total / whole) + Number(extending),
		laid: extending ? rest - bricksToFinish : rest,
		needed: extending ? bricksToExtend : bricksToFinish
	};
}
