import { fail } from '@sveltejs/kit';
import { addDays, daysFrom, periodAround } from '#lib/day.ts';
import { formatAmount, formatPart } from '#lib/format.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { listEntries } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { firstMoodDay, listMoods } from '#lib/server/db/mood.ts';
import { listTrackers } from '#lib/server/db/tracker.ts';
import { getWeeklyChange, setWeeklyChange } from '#lib/server/db/weekly-change.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { text } from '#lib/server/tracker-form.ts';
import { goalProgress, isActive, isDone, total } from '#lib/progress.ts';
import {
	averageMood,
	bricks,
	budgetAverage,
	change,
	daysCheckedIn,
	habitsDone,
	habitShare,
	isWithin,
	moodByWeekday,
	moodCounts,
	moodDifferences,
	neededDays,
	partOf,
	partsOf,
	spanAround,
	spanBefore,
	withinBudget,
	type Span,
	type Tracked,
	type View
} from '#lib/review.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const by = url.searchParams.get('by');
	const view: View = by === 'month' || by === 'year' ? by : 'week';
	const span = spanAround(day, view, today);
	const before = spanBefore(span, view);
	const parts = partsOf(span, view);
	const compared = (rule: (span: Span) => number | null) => {
		const value = rule(span);
		return { value, change: change(value, rule(before)) };
	};

	const entries = listEntries(db(), userId, today);
	const trackers = listTrackers(db(), userId).map((tracker): Tracked => ({
		tracker,
		entries: entries.get(tracker.id) ?? new Map()
	}));
	const habits = trackers.filter(({ tracker }) => tracker.rule === 'at_least');
	const budgets = trackers.filter(({ tracker }) => tracker.rule === 'under');
	const moods = listMoods(db(), userId, before.first, span.until);
	const firstMood = firstMoodDay(db(), userId);

	const [monthStart, monthEnd] = periodAround(day, 'month');
	const inMonth = listMoods(db(), userId, monthStart, monthEnd);
	/** The habits in use on a day, and whether each was done. */
	const habitsOn = (day: string) =>
		habits
			.filter(({ tracker }) => isActive(tracker, day))
			.map(({ tracker, entries }) => ({
				id: tracker.id,
				name: tracker.name,
				done: isDone(tracker, entries, day)
			}));

	return {
		today,
		weeklyChange: getWeeklyChange(db(), userId, periodAround(today, 'week')[0]),
		view,
		span,
		nextDay: span.last < today ? spanAround(addDays(span.last, 1), view, today).until : null,
		parts: parts.map(({ first, last, until }) => ({
			label: formatPart(first, last, partOf[view]),
			later: first > until
		})),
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
				bricks: bricks(habit, span.until)
			})),
		day,
		dayMood: inMonth.get(day),
		dayHabits: habitsOn(day),
		/** What was logged that day for budgets and goals, and the steps that were finished. */
		dayAmounts: trackers
			.filter(({ tracker, entries }) => tracker.rule !== 'at_least' && entries.has(day))
			.map(({ tracker: { id, name, unit }, entries }) => ({
				id,
				name,
				amount: formatAmount(entries.get(day)!, unit)
			})),
		daySteps: trackers.flatMap(({ tracker }) =>
			tracker.steps.filter(({ finishedDay }) => finishedDay === day)
		),
		monthHabits: Object.fromEntries(
			daysFrom(monthStart, monthEnd < today ? monthEnd : today).map((day) => [
				day,
				habitsOn(day).map(({ done }) => done)
			])
		),
		monthMoods: Object.fromEntries([...inMonth].map(([day, { value }]) => [day, value])),
		moodCounts: moodCounts(moods, span),
		moodByWeekday: moodByWeekday(moods, span),
		moodDifferences: moodDifferences(habits, moods, span).slice(0, 6),
		neededDays: neededDays(span),
		budgets: budgets
			.filter(({ tracker }) => isActive(tracker, span.until))
			.map((budget) => {
				const average = budgetAverage(budget, span);
				const averageBefore = budgetAverage(budget, before);
				const byPart = parts.map((part) => {
					const result = budgetAverage(budget, part);
					return result && { ...result, within: isWithin(result) };
				});
				const { id, name, unit, period } = budget.tracker;
				return {
					id,
					name,
					unit,
					period,
					average,
					total: total(budget.entries, span.first, span.until),
					change: average && averageBefore?.used ? average.used / averageBefore.used - 1 : null,
					byPart,
					/** The top of the chart. */
					top:
						Math.max(...byPart.map((part) => (part ? Math.max(part.used, part.limit ?? 0) : 0))) *
							1.05 || 1
				};
			}),
		goals: trackers
			.filter(({ tracker }) => tracker.rule === 'reach' && isActive(tracker, span.until))
			.map(({ tracker, entries }) => {
				const { reached, target, pace, daysLeft } = goalProgress(tracker, entries, span.until);
				const { id, name, unit, steps } = tracker;
				return {
					id,
					name,
					unit,
					value: reached,
					target,
					pace,
					daysLeft,
					hasSteps: steps.length > 0
				};
			})
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const { id: userId, today } = signedIn(locals);
		const change = text(await request.formData(), 'change').replace(/\s+/g, ' ');
		if (change.length > 90) return fail(400, { message: 'Use at most 90 characters.' });
		setWeeklyChange(db(), userId, periodAround(today, 'week')[0], change);
		return { message: change ? 'Saved.' : 'Removed.' };
	}
};
