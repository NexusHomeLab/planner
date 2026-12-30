import { addDays } from '#lib/day.ts';
import { hasAmounts } from '#lib/review.ts';
import { chosenDay, usableDay } from '#lib/server/chosen-day.ts';
import { db } from '#lib/server/db/index.ts';
import { listMoods } from '#lib/server/db/mood.ts';
import { listTracked } from '#lib/server/review-period.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { targetOn } from '#lib/tracker.ts';
import { budgetWeek, habitWeek, inWeek, weekDays, weekOf } from '#lib/week.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const days = weekOf(day);
	const used = listTracked(db(), userId, today).filter((tracked) => inWeek(tracked, days, today));
	const moods = listMoods(db(), userId, days[0], days[6] < today ? days[6] : today);
	const nextMonday = usableDay(addDays(days[6], 1), today);
	return {
		day,
		today,
		days,
		/** Null where there's nothing to open: `chosenDay` has the same limits. */
		weekBefore: usableDay(addDays(days[0], -1), today) ?? null,
		// This week is the one with today in it.
		weekAfter: nextMonday && weekOf(nextMonday).includes(today) ? today : (nextMonday ?? null),
		habits: used
			.filter(({ tracker }) => tracker.rule === 'at_least')
			.map((habit) => ({
				id: habit.tracker.id,
				name: habit.tracker.name,
				unit: habit.tracker.unit,
				hasAmount: hasAmounts(habit.tracker),
				...habitWeek(habit, days, today),
				byDay: weekDays(habit, days, today)
			})),
		budgets: used
			.filter(({ tracker }) => tracker.rule === 'under')
			.map((budget) => {
				const { id, name, unit, period } = budget.tracker;
				const { used, inWeek, last } = budgetWeek(budget, days, today);
				return {
					...{ id, name, unit, period, used, inWeek, limit: targetOn(budget.tracker, last) },
					byDay: weekDays(budget, days, today)
				};
			}),
		moods: days.map((day) => moods.get(day)?.value ?? null)
	};
};
