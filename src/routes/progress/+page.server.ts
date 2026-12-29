import { fail } from '@sveltejs/kit';
import { addDays, daysFrom, periodAround } from '#lib/day.ts';
import { formatAmount, formatPart } from '#lib/format.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { db } from '#lib/server/db/index.ts';
import { listMoods } from '#lib/server/db/mood.ts';
import { getWeeklyChange, setWeeklyChange } from '#lib/server/db/weekly-change.ts';
import { listTracked, reviewPeriod } from '#lib/server/review-period.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { parseWeeklyChange } from '#lib/server/mood-form.ts';
import { FormError, text } from '#lib/server/tracker-form.ts';
import { isActive, isDone } from '#lib/progress.ts';
import { partOf, spanAround, type View } from '#lib/review.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const by = url.searchParams.get('by');
	const view: View = by === 'month' || by === 'year' ? by : 'week';
	const trackers = listTracked(db(), userId, today);
	const review = reviewPeriod(db(), userId, trackers, { day, view, today });
	const { span } = review;

	const [monthStart, monthEnd] = periodAround(day, 'month');
	const inMonth = listMoods(db(), userId, monthStart, monthEnd);
	/** The habits in use on a day, and whether each was done. */
	const habitsOn = (day: string) =>
		trackers
			.filter(({ tracker }) => tracker.rule === 'at_least' && isActive(tracker, day))
			.map(({ tracker, entries }) => ({
				id: tracker.id,
				name: tracker.name,
				done: isDone(tracker, entries, day)
			}));

	return {
		...review,
		today,
		weeklyChange: getWeeklyChange(db(), userId, periodAround(today, 'week')[0]),
		nextDay: span.last < today ? spanAround(addDays(span.last, 1), view, today).until : null,
		parts: review.parts.map(({ first, last, until }) => ({
			label: formatPart(first, last, partOf[view]),
			later: first > until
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
		budgets: review.budgets.map((budget) => ({
			...budget,
			/** The top of the chart. */
			top:
				Math.max(
					...budget.byPart.map((part) => (part ? Math.max(part.used, part.limit ?? 0) : 0))
				) * 1.05 || 1
		}))
	};
};

export const actions: Actions = {
	default: async ({ locals, request }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		try {
			const change = parseWeeklyChange(text(form, 'change'));
			setWeeklyChange(db(), userId, periodAround(today, 'week')[0], change);
			return { message: change ? 'Saved.' : 'Removed.' };
		} catch (problem) {
			if (problem instanceof FormError) return fail(400, { message: problem.message });
			throw problem;
		}
	}
};
