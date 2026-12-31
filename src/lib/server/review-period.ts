import type { DatabaseSync } from 'node:sqlite';
import { fellDay, isStar, reachedDay } from '#lib/goal.ts';
import { daysDone, goalProgress, isActive, total } from '#lib/progress.ts';
import {
	averageMood,
	budgetAverage,
	change,
	daysCheckedIn,
	feelingReview,
	habitAverage,
	habitNeeded,
	habitsDone,
	habitShare,
	hasAmounts,
	isPartWithin,
	moodByWeekday,
	moodCounts,
	moodDifferences,
	neededDays,
	partsOf,
	spanAround,
	spanBefore,
	withinBudget,
	type Span,
	type Tracked,
	type View
} from '#lib/review.ts';
import { reachedBy } from '#lib/tracker.ts';
import { listEntries } from './db/entry.ts';
import { firstMoodDay, listMoods } from './db/mood.ts';
import { listRebuilds } from './db/goal.ts';
import { listTrackers } from './db/tracker.ts';

/** Everything the person tracks, with what was logged up to `lastDay`. */
export function listTracked(db: DatabaseSync, userId: number, lastDay: string): Tracked[] {
	const entries = listEntries(db, userId, lastDay);
	return listTrackers(db, userId).map((tracker) => ({
		tracker,
		entries: entries.get(tracker.id) ?? new Map<string, number>()
	}));
}

/** The numbers for the week, month or year that `day` is in, compared with the one before. */
export function reviewPeriod(
	db: DatabaseSync,
	userId: number,
	trackers: Tracked[],
	{ day, view, today }: { day: string; view: View; today: string }
) {
	const span = spanAround(day, view, today);
	const before = spanBefore(span, view);
	const parts = partsOf(span, view);
	const compared = (rule: (span: Span) => number | null) => {
		const value = rule(span);
		return { value, change: change(value, rule(before)) };
	};
	const habits = trackers.filter(({ tracker }) => tracker.rule === 'at_least');
	const amountsOf = (habit: Tracked) => {
		const average = habitAverage(habit, span);
		return {
			unit: habit.tracker.unit,
			average,
			change: change(average?.logged ?? null, habitAverage(habit, before)?.logged ?? null),
			needed: habitNeeded(habit, span, today),
			byPart: parts.map((part) => habitAverage(habit, part))
		};
	};
	const budgets = trackers.filter(({ tracker }) => tracker.rule === 'under');
	const moods = listMoods(db, userId, before.first, span.until);
	const rebuilds = listRebuilds(db, userId);
	const firstMood = firstMoodDay(db, userId);

	return {
		view,
		span,
		parts,
		summary: {
			habits: compared((span) => habitsDone(habits, span)),
			budgets: compared((span) => withinBudget(budgets, span)),
			mood: compared((span) => averageMood(moods, span)),
			checkedIn: compared((span) => daysCheckedIn(moods, span, firstMood))
		},
		// As they were at the end of the period.
		habits: habits
			.filter(({ tracker }) => isActive(tracker, span.until))
			.map((habit) => ({
				id: habit.tracker.id,
				name: habit.tracker.name,
				...compared((span) => habitShare(habit, span)),
				byPart: parts.map((part) => habitShare(habit, part)),
				daysDone: daysDone(habit.tracker, habit.entries, habit.tracker.startDay, span.until),
				/** Null for a habit that's only done or not. */
				amounts: hasAmounts(habit.tracker) ? amountsOf(habit) : null
			})),
		moodCounts: moodCounts(moods, span),
		moodByWeekday: moodByWeekday(moods, span),
		moodDifferences: moodDifferences(habits, moods, span).slice(0, 6),
		feelings: feelingReview(habits, moods, span, before),
		/** How many days have a mood, in this period and the one before. */
		daysWithMood: [span, before].map((span) =>
			moodCounts(moods, span).reduce((sum, count) => sum + count, 0)
		),
		neededDays: neededDays(span),
		budgets: budgets
			.filter(({ tracker }) => isActive(tracker, span.until))
			.map((budget) => {
				const average = budgetAverage(budget, span);
				const averageBefore = budgetAverage(budget, before);
				const { id, name, unit, period } = budget.tracker;
				return {
					id,
					name,
					unit,
					period,
					average,
					total: total(budget.entries, span.first, span.until),
					change: average && averageBefore?.used ? average.used / averageBefore.used - 1 : null,
					byPart: parts.map((part) => {
						const result = budgetAverage(budget, part);
						return result && { ...result, within: isPartWithin(budget, part) };
					})
				};
			}),
		goals: trackers
			.filter(({ tracker }) => tracker.rule === 'reach' && isActive(tracker, span.until))
			// A goal that was reached before is only a star.
			.filter(
				({ tracker, entries }) => !isStar(reachedDay(tracker, entries, span.until), span.first)
			)
			.map(({ tracker, entries }) => {
				const { reached, target, share, pace, daysLeft } = goalProgress(
					tracker,
					entries,
					span.until
				);
				const { id, name, unit, start } = tracker;
				return {
					id,
					name,
					unit,
					reachedBy: reachedBy(tracker),
					start,
					reached,
					target,
					share,
					pace,
					daysLeft,
					fell: fellDay(tracker, span.until, rebuilds.get(id))
				};
			})
	};
}
