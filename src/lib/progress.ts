import { daysBetween, periodAround } from './day.ts';
import { countsSteps, shareOf, targetOn, type Step, type Tracker } from './tracker.ts';

/** A tracker's totals by day. A day that isn't in it has no entry. */
export type Entries = ReadonlyMap<string, number>;

/** Whether the tracker is in use on `day`: from its start until the day it's archived. */
export function isActive(tracker: Tracker, day: string): boolean {
	return tracker.startDay <= day && (!tracker.archivedDay || day < tracker.archivedDay);
}

/** The sum of the entries from `first` to `last`, without the tiny errors of adding decimals. */
export function total(entries: Entries, first: string, last: string): number {
	let sum = 0;
	for (const [day, amount] of entries) if (day >= first && day <= last) sum += amount;
	return Math.round(sum * 100) / 100;
}

/** A daily habit is done when its target is met, a weekly one on any day with something logged. */
export function isDone(habit: Tracker, entries: Entries, day: string): boolean {
	const amount = entries.get(day) ?? 0;
	return habit.period === 'week' ? amount > 0 : amount >= targetOn(habit, day);
}

export function daysDone(habit: Tracker, entries: Entries, first: string, last: string): number {
	let count = 0;
	for (const day of entries.keys()) {
		if (day >= first && day <= last && isDone(habit, entries, day)) count++;
	}
	return count;
}

export interface BudgetProgress {
	used: number;
	limit: number;
	/** How much of the period has passed, from 0 to 1. A daily budget has none. */
	pace: number | null;
}

/** The budget's day, week or month up to and including `day`. */
export function budgetProgress(budget: Tracker, entries: Entries, day: string): BudgetProgress {
	const period = budget.period ?? 'day';
	const [first, last] = periodAround(day, period);
	return {
		used: total(entries, first, day),
		limit: targetOn(budget, day),
		pace: period === 'day' ? null : (daysBetween(first, day) + 1) / (daysBetween(first, last) + 1)
	};
}

export interface GoalProgress {
	/** A total or a number of steps, or what was measured last. Null if that's still nothing. */
	reached: number | null;
	target: number;
	/** How much of the way that is, from 0. It's more than 1 past the target. */
	share: number;
	/** How much of the time until the due day has passed, from 0 to 1. */
	pace: number | null;
	/** Negative once the due day has passed. */
	daysLeft: number | null;
	nextStep: Step | null;
}

function lastMeasured(entries: Entries, first: string, last: string): number | null {
	const days = [...entries.keys()].filter((day) => day >= first && day <= last);
	return days.length ? entries.get(days.reduce((a, b) => (a > b ? a : b)))! : null;
}

/** Everything towards the goal up to and including `day`. */
export function goalProgress(goal: Tracker, entries: Entries, day: string): GoalProgress {
	const { startDay, dueDay, steps } = goal;
	const daysLeft = dueDay ? daysBetween(day, dueDay) : null;
	const gone = daysBetween(startDay, day);
	const target = targetOn(goal, day);
	const reached = countsSteps(goal)
		? steps.filter((step) => step.finishedDay && step.finishedDay <= day).length
		: goal.start === null
			? total(entries, startDay, day)
			: lastMeasured(entries, startDay, day);
	return {
		reached,
		target,
		share: reached === null ? 0 : shareOf(goal, reached, target),
		pace: daysLeft === null ? null : daysLeft <= 0 ? 1 : gone / (gone + daysLeft),
		daysLeft,
		nextStep: steps.find((step) => !step.finishedDay) ?? null
	};
}
