import { addDays, daysBetween, daysFrom, periodAround } from './day.ts';
import { moods as scale, type Mood } from './mood.ts';
import { daysDone, isActive, isDone, total, type Entries } from './progress.ts';
import { targetOn, type Tracker } from './tracker.ts';

/*
 * The rules for looking back over a week, a month or a year. Wherever a result is null, there isn't enough to go on yet.
 */

export type View = 'week' | 'month' | 'year';

/** A stretch of days. Only the days up to and including `until` count: the rest haven't come yet. */
export interface Span {
	first: string;
	last: string;
	until: string;
	size: 'day' | View;
}

export type Moods = ReadonlyMap<string, Mood>;
export interface Tracked {
	tracker: Tracker;
	entries: Entries;
}

const earliest = (a: string, b: string) => (a < b ? a : b);
const lengthOf = (first: string, last: string) => daysBetween(first, last) + 1;

/** The week, month or year that `day` is in, up to today. */
export function spanAround(day: string, view: View, today: string): Span {
	const [first, last] = periodAround(day, view);
	return { first, last, until: earliest(last, today), size: view };
}

/** The one before it. If `span` isn't over yet, only as many days of it count. */
export function spanBefore(span: Span, view: View): Span {
	const [first, last] = periodAround(addDays(span.first, -1), view);
	const until =
		span.until === span.last
			? last
			: earliest(last, addDays(first, daysBetween(span.first, span.until)));
	return { first, last, until, size: view };
}

/** The days, weeks or months in a span. The first and last week of a month can be shorter. */
function split(span: Span, size: 'day' | 'week' | 'month'): Span[] {
	const pieces: Span[] = [];
	for (let first = span.first; first <= span.last; first = addDays(pieces.at(-1)!.last, 1)) {
		const last = earliest(periodAround(first, size)[1], span.last);
		pieces.push({ first, last, until: earliest(last, span.until), size });
	}
	return pieces;
}

/** What each bar of a chart stands for. */
export const partOf = { week: 'day', month: 'week', year: 'month' } as const;

export const partsOf = (span: Span, view: View) => split(span, partOf[view]);

const daysIn = ({ first, until }: Span) => daysFrom(first, until);

/** How much `now` is above `before`. */
export const change = (now: number | null, before: number | null) =>
	now === null || before === null ? null : now - before;

const average = (values: number[]) =>
	values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/**
 * How much of a habit was done, from 0 to 1. A daily habit counts every day it was in use. A weekly one asks
 * for an even part of its days in a week that isn't whole, and more than that in one week doesn't make up for
 * another.
 */
export function habitShare({ tracker, entries }: Tracked, span: Span): number | null {
	let done = 0;
	let asked = 0;
	for (const piece of tracker.period === 'week' ? split(span, 'week') : [span]) {
		const days = daysIn(piece).filter((day) => isActive(tracker, day));
		if (days.length === 0) continue;
		const doneDays = days.filter((day) => isDone(tracker, entries, day)).length;
		const wanted =
			tracker.period === 'week' ? (targetOn(tracker, days.at(-1)!) * days.length) / 7 : days.length;
		done += Math.min(doneDays, wanted);
		asked += wanted;
	}
	return asked ? done / asked : null;
}

/** Whether a habit asks for an amount each day. Others are only done or not. */
export const hasAmounts = ({ period, unit, targets }: Tracker) =>
	period === 'day' && (unit !== '' || targets.some(({ amount }) => amount !== 1));

export interface HabitAverage {
	/** What was logged on average. */
	logged: number;
	/** The average target on those same days. */
	target: number;
	/** How many days have an entry. The others are left out. */
	days: number;
}

/** The average amount a day of a daily habit, over the days with an entry. */
export function habitAverage({ tracker, entries }: Tracked, span: Span): HabitAverage | null {
	const days = daysIn(span).filter((day) => isActive(tracker, day) && entries.has(day));
	if (days.length === 0) return null;
	return {
		logged: average(days.map((day) => entries.get(day)!))!,
		target: average(days.map((day) => targetOn(tracker, day)))!,
		days: days.length
	};
}

/**
 * The amount a day, from today to the end of the span, that brings the average to the target. What was logged today is
 * left out, because today isn't over. Null when the span is over, or nothing was logged in it before today.
 */
export function habitNeeded(habit: Tracked, span: Span, today: string): number | null {
	if (span.until !== today) return null;
	const before = habitAverage(habit, { ...span, until: addDays(today, -1) });
	if (!before) return null;
	const missing = (before.target - before.logged) * before.days;
	return Math.max(0, targetOn(habit.tracker, today) + missing / lengthOf(today, span.last));
}

/**
 * How well a habit has kept up over the 4 weeks up to and including `day`, or since it started. It's the days it was
 * done, divided by the days it asked for. Unlike in `habitShare`, extra days make up for others.
 */
export function onTrack({ tracker, entries }: Tracked, day: string): number {
	const first = [addDays(day, -27), tracker.startDay].sort()[1];
	const asked =
		(daysBetween(first, day) + 1) * (tracker.period === 'week' ? targetOn(tracker, day) / 7 : 1);
	return daysDone(tracker, entries, first, day) / asked;
}

/** The average over habits, so each one counts the same. */
export const habitsDone = (habits: Tracked[], span: Span) =>
	average(habits.map((habit) => habitShare(habit, span)).filter((share) => share !== null));

const sizes = ['day', 'week', 'month', 'year'];

/** Whether a span is too short to compare with the budget's limit, such as a day of a weekly budget. */
const isShorter = (span: Span, { period }: Tracker) =>
	sizes.indexOf(span.size) < sizes.indexOf(period ?? 'day');

const hasEntry = (entries: Entries, days: string[]) => days.some((day) => entries.has(day));

/**
 * The budget's own days, weeks or months in the span, with what was used and the limit. One without any entry is
 * left out, unless the budget counts missing days as zero. One that's cut off has an even part of the limit.
 */
function budgetPieces({ tracker, entries }: Tracked, span: Span) {
	const period = tracker.period ?? 'day';
	return split(span, period)
		.filter(
			(piece) =>
				tracker.startDay <= piece.until &&
				(!tracker.archivedDay || tracker.archivedDay > piece.first) &&
				piece.first <= piece.until &&
				(tracker.missingIsZero || hasEntry(entries, daysIn(piece)))
		)
		.map((piece) => {
			const [first, last] = periodAround(piece.first, period);
			const share = lengthOf(piece.first, piece.last) / lengthOf(first, last);
			return {
				share,
				used: total(entries, piece.first, piece.until),
				limit: targetOn(tracker, last) * share
			};
		});
}

export interface BudgetAverage {
	used: number;
	/** Null when the span is shorter than the budget's own period. `used` is then only what was logged. */
	limit: number | null;
}

/** What was used on average in each of the budget's own days, weeks or months, and the limit for one. */
export function budgetAverage(budget: Tracked, span: Span): BudgetAverage | null {
	const { tracker, entries } = budget;
	if (isShorter(span, tracker)) {
		return hasEntry(entries, daysIn(span))
			? { used: total(entries, span.first, span.until), limit: null }
			: null;
	}
	const pieces = budgetPieces(budget, span);
	const sum = (key: 'share' | 'used' | 'limit') =>
		pieces.reduce((sum, piece) => sum + piece[key], 0);
	return pieces.length
		? { used: sum('used') / sum('share'), limit: sum('limit') / sum('share') }
		: null;
}

/** The small allowance is for the errors of dividing, not for the person. */
export const isWithin = ({ used, limit }: BudgetAverage) => limit === null || used <= limit + 1e-9;

/**
 * The share of a budget's own days, weeks or months that were within the limit, from 0 to 1. It's the average over
 * budgets, so each one counts the same.
 */
export const withinBudget = (budgets: Tracked[], span: Span) =>
	average(
		budgets
			.filter(({ tracker }) => !isShorter(span, tracker))
			.map((budget) => average(budgetPieces(budget, span).map((piece) => Number(isWithin(piece)))))
			.filter((share) => share !== null)
	);

const averageOn = (moods: Moods, days: string[]) =>
	average(days.flatMap((day) => moods.get(day)?.value ?? []));

/** From 1 to 10, over the days that have a mood. */
export const averageMood = (moods: Moods, span: Span) => averageOn(moods, daysIn(span));

/** How many days had each mood, from 1 to 10. */
export function moodCounts(moods: Moods, span: Span): number[] {
	const counts = scale.map(() => 0);
	for (const day of daysIn(span)) {
		const mood = moods.get(day);
		if (mood) counts[mood.value - 1]++;
	}
	return counts;
}

/** The average mood on each day of the week, from Monday to Sunday. */
export const moodByWeekday = (moods: Moods, span: Span) =>
	[0, 1, 2, 3, 4, 5, 6].map((index) =>
		averageOn(
			moods,
			daysIn(span).filter((day) => daysBetween(periodAround(day, 'week')[0], day) === index)
		)
	);

/** The share of days that have a mood, from 0 to 1. Days before `firstDay`, the first mood ever, don't count. */
export function daysCheckedIn(
	moods: Moods,
	span: Span,
	firstDay: string | undefined
): number | null {
	const days = daysIn(span).filter((day) => firstDay && day >= firstDay);
	const logged = days.filter((day) => moods.has(day)).length;
	return logged ? logged / days.length : null;
}

/** How many days with a mood there must be on both sides before a difference is shown. */
export const neededDays = (span: Span) => (span.size === 'year' ? 8 : 5);

export interface MoodDifference {
	name: string;
	/** The average mood on days with it, minus the average on days without it. Not a cause. */
	difference: number;
	daysWith: number;
	daysWithout: number;
}

/** For each habit and tag with enough days on both sides. The largest differences come first. */
export function moodDifferences(habits: Tracked[], moods: Moods, span: Span): MoodDifference[] {
	const days = daysIn(span).filter((day) => moods.has(day));
	const tags = new Set(days.flatMap((day) => moods.get(day)!.tags));
	const compare = (name: string, among: string[], isWith: (day: string) => boolean) => {
		const on = among.filter(isWith);
		const off = among.filter((day) => !isWith(day));
		if (Math.min(on.length, off.length) < neededDays(span)) return [];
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

/** A number on days with a feeling, and on days without it. */
interface Sides {
	with: number;
	without: number;
}

export interface FeelingReview {
	name: string;
	days: number;
	/** The same in the period before, or null if it had no mood on any day. */
	daysBefore: number | null;
	/** The average mood, or null without enough days on both sides. */
	mood: Sides | null;
	/** The share of days each habit was done, for those with enough days on both sides. The largest differences come first. */
	habits: (Sides & { name: string })[];
}

/** How often each feeling was chosen, most often first, and what those days had. It says nothing about causes. */
export function feelingReview(
	habits: Tracked[],
	moods: Moods,
	span: Span,
	before: Span
): FeelingReview[] {
	const logged = daysIn(span).filter((day) => moods.has(day));
	const loggedBefore = daysIn(before).filter((day) => moods.has(day));
	const names = new Set(logged.flatMap((day) => moods.get(day)!.feelings));
	return [...names]
		.map((name) => {
			const has = (day: string) => moods.get(day)!.feelings.includes(name);
			const compare = (days: string[], valueOf: (day: string) => number): Sides | null => {
				const on = days.filter(has);
				const off = days.filter((day) => !has(day));
				if (Math.min(on.length, off.length) < neededDays(span)) return null;
				return { with: average(on.map(valueOf))!, without: average(off.map(valueOf))! };
			};
			return {
				name,
				days: logged.filter(has).length,
				daysBefore: loggedBefore.length ? loggedBefore.filter(has).length : null,
				mood: compare(logged, (day) => moods.get(day)!.value),
				habits: habits
					.flatMap(({ tracker, entries }) => {
						const sides = compare(
							logged.filter((day) => isActive(tracker, day)),
							(day) => Number(isDone(tracker, entries, day))
						);
						return sides ? [{ name: tracker.name, ...sides }] : [];
					})
					.sort((a, b) => Math.abs(b.with - b.without) - Math.abs(a.with - a.without))
			};
		})
		.sort((a, b) => b.days - a.days);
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
