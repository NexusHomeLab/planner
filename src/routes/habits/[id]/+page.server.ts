import { error } from '@sveltejs/kit';
import { addDays } from '#lib/day.ts';
import { describe } from '#lib/format.ts';
import { habitOn } from '#lib/habit.ts';
import { daysDone, isActive } from '#lib/progress.ts';
import { habitShare } from '#lib/review.ts';
import { chosenDay, usableDay } from '#lib/server/chosen-day.ts';
import { setTotal, undo } from '#lib/server/day-actions.ts';
import { db } from '#lib/server/db/index.ts';
import { listTracked } from '#lib/server/review-period.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { habitGrid, shareByWeekday, streaks, weeksInGrid, weeksMet } from '#lib/streak.ts';
import type { Actions, PageServerLoad } from './$types';

/** How many weeks fit on a phone. The grid's styles hide the others. */
const weeksOnPhone = 22;

export const load: PageServerLoad = ({ locals, params, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const habits = listTracked(db(), userId, today).filter(
		({ tracker }) => tracker.rule === 'at_least' && isActive(tracker, day)
	);
	const habit = habits.find(({ tracker }) => tracker.id === Number(params.id));
	const to = usableDay(url.searchParams.get('to') ?? today, today);
	if (!habit || !to) error(404, 'There is no such habit on that day.');

	const { tracker, entries } = habit;
	const weeks = habitGrid(habit, to, today);
	const lastDay = weeks.at(-1)!.days[6].day;
	/** What a screen with room for `count` weeks shows, and the last days of what's before and after it. */
	const pageOf = (count: number) => {
		const [{ day: first }] = weeks[weeksInGrid - count].days;
		const after = addDays(lastDay, count * 7);
		return {
			first: first < tracker.startDay ? tracker.startDay : first,
			last: lastDay < today ? lastDay : today,
			before: first > tracker.startDay ? addDays(first, -1) : null,
			after: lastDay < today ? (after < today ? after : today) : null
		};
	};
	return {
		day,
		today,
		/** Null where there's nothing to open: `chosenDay` has the same limits. */
		dayBefore: usableDay(addDays(day, -1), today) ?? null,
		dayAfter: usableDay(addDays(day, 1), today) ?? null,
		habits: habits.map((habit) => habitOn(habit, day, today)),
		habit: {
			...habitOn(habit, day, today),
			says: describe(tracker, day),
			startDay: tracker.startDay,
			streaks: streaks(habit, day, today),
			daysDone: daysDone(tracker, entries, tracker.startDay, day),
			/** Over the past year. A weekly habit has its weeks instead. */
			share:
				tracker.period === 'week'
					? null
					: habitShare(habit, { first: addDays(day, -364), last: day, until: day, size: 'year' }),
			weeksMet: tracker.period === 'week' ? weeksMet(habit, day, today) : null,
			byWeekday: shareByWeekday(habit, day)
		},
		weeks,
		pages: { wide: pageOf(weeksInGrid), narrow: pageOf(weeksOnPhone) }
	};
};

export const actions: Actions = { set: setTotal, undo };
