import { fail } from '@sveltejs/kit';
import { daysFrom, periodAround } from '#lib/day.ts';
import { formatAmount } from '#lib/format.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { listEntries } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { firstMoodDay, listMoods } from '#lib/server/db/mood.ts';
import { listTrackers } from '#lib/server/db/tracker.ts';
import { getWeeklyChange, setWeeklyChange } from '#lib/server/db/weekly-change.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { text } from '#lib/server/tracker-form.ts';
import { goalProgress, isActive, isDone } from '#lib/progress.ts';
import {
	averageMood,
	bricks,
	budgetAverage,
	change,
	daysCheckedIn,
	daysPer,
	fullWeeks,
	habitsDone,
	habitShare,
	isWithin,
	moodByWeekday,
	moodCounts,
	moodDifferences,
	weeksInBudget,
	type Tracked,
	type Week
} from '#lib/review.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const count = url.searchParams.get('weeks') === '12' ? 12 : 4;
	const weeks = fullWeeks(today, count);
	const weeksBefore = fullWeeks(today, count, true);
	const compared = (rule: (weeks: Week[]) => number | null) => {
		const value = rule(weeks);
		return { value, change: change(value, rule(weeksBefore)) };
	};

	const perParam = url.searchParams.get('per');
	const per = perParam === 'day' || perParam === 'month' ? perParam : 'week';
	const averagePer = (budget: Tracked, weeks: Week[]) => {
		const result = budgetAverage(budget, weeks);
		return result && { used: result.used * daysPer[per], limit: result.limit * daysPer[per] };
	};

	const entries = listEntries(db(), userId, today);
	const trackers = listTrackers(db(), userId).map((tracker): Tracked => ({
		tracker,
		entries: entries.get(tracker.id) ?? new Map()
	}));
	const habits = trackers.filter(({ tracker }) => tracker.rule === 'at_least');
	const budgets = trackers.filter(({ tracker }) => tracker.rule === 'under');
	const moods = listMoods(db(), userId, weeksBefore[0][0], today);
	const firstMood = firstMoodDay(db(), userId);

	const day = chosenDay(url, today);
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
		count,
		weeks,
		summary: {
			habits: compared((weeks) => habitsDone(habits, weeks)),
			budgets: compared((weeks) => weeksInBudget(budgets, weeks)),
			mood: compared((weeks) => averageMood(moods, weeks)),
			checkedIn: compared((weeks) => daysCheckedIn(moods, weeks, firstMood))
		},
		habits: habits
			.filter(({ tracker }) => isActive(tracker, today))
			.map((habit) => ({
				id: habit.tracker.id,
				name: habit.tracker.name,
				...compared((weeks) => habitShare(habit, weeks)),
				byWeek: weeks.map((week) => habitShare(habit, [week])),
				bricks: bricks(habit, today)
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
		moodCounts: moodCounts(moods, weeks),
		moodByWeekday: moodByWeekday(moods, weeks),
		moodDifferences: moodDifferences(habits, moods, weeks).slice(0, 6),
		per,
		budgets: budgets
			.filter(({ tracker }) => isActive(tracker, today))
			.map((budget) => {
				const average = averagePer(budget, weeks);
				const before = averagePer(budget, weeksBefore);
				const byWeek = weeks.map((week) => {
					const result = averagePer(budget, [week]);
					return result && { ...result, within: isWithin(result) };
				});
				const { id, name, unit } = budget.tracker;
				return {
					id,
					name,
					unit,
					average,
					change: average && before?.used ? average.used / before.used - 1 : null,
					byWeek,
					/** The top of the chart. */
					top:
						Math.max(...byWeek.map((week) => (week ? Math.max(week.used, week.limit) : 0))) * 1.05
				};
			}),
		goals: trackers
			.filter(({ tracker }) => tracker.rule === 'reach' && isActive(tracker, today))
			.map(({ tracker, entries }) => {
				const { reached, target, pace, daysLeft } = goalProgress(tracker, entries, today);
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
