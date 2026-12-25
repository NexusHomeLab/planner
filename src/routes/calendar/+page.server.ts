import { error, fail } from '@sveltejs/kit';
import { daysFrom, parseDay, periodAround } from '#lib/day.ts';
import { formatAmount } from '#lib/format.ts';
import { isActive, isDone } from '#lib/progress.ts';
import { listEntries } from '#lib/server/db/entry.ts';
import { addEvent, listEvents, removeEvent } from '#lib/server/db/event.ts';
import { db } from '#lib/server/db/index.ts';
import { listMoods } from '#lib/server/db/mood.ts';
import { listTrackers } from '#lib/server/db/tracker.ts';
import { parseEvent } from '#lib/server/event-form.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { FormError, text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

/** The day in the address, or today. Unlike on Today, it can be in the future. */
function calendarDay(url: URL, today: string): string {
	const value = url.searchParams.get('day');
	const day = value === null ? today : parseDay(value);
	if (!day || day < '2000' || day >= '2100') error(404, 'There is nothing to see on that day.');
	return day;
}

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = calendarDay(url, today);
	const [first, last] = periodAround(day, 'month');
	const entries = listEntries(db(), userId, last);
	const trackers = listTrackers(db(), userId).map((tracker) => ({
		tracker,
		days: entries.get(tracker.id) ?? new Map<string, number>()
	}));
	/** The habits in use on a day, and whether each was done. */
	const habitsOn = (day: string) =>
		trackers
			.filter(({ tracker }) => tracker.rule === 'at_least' && isActive(tracker, day))
			.map(({ tracker: habit, days }) => ({
				id: habit.id,
				name: habit.name,
				done: isDone(habit, days, day)
			}));

	return {
		day,
		today,
		moods: listMoods(db(), userId, first, last),
		events: listEvents(db(), userId, first, last),
		/** For each day so far, whether each habit was done. */
		habitDots: Object.fromEntries(
			daysFrom(first, last < today ? last : today).map((day) => [
				day,
				habitsOn(day).map(({ done }) => done)
			])
		),
		habits: day <= today ? habitsOn(day) : [],
		amounts: trackers
			.filter(({ tracker, days }) => tracker.rule !== 'at_least' && days.has(day))
			.map(({ tracker: { id, name, unit }, days }) => ({
				id,
				name,
				amount: formatAmount(days.get(day)!, unit)
			}))
	};
};

export const actions: Actions = {
	addEvent: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		try {
			addEvent(db(), userId, parseEvent(await request.formData(), calendarDay(url, today)));
			return { message: 'Event added.' };
		} catch (error) {
			if (error instanceof FormError) return fail(400, { message: error.message });
			throw error;
		}
	},
	removeEvent: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const eventId = Number(text(await request.formData(), 'event'));
		if (!removeEvent(db(), userId, eventId)) error(404, 'There is no such event.');
		return { message: 'Event removed.' };
	}
};
