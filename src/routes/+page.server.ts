import { error, fail } from '@sveltejs/kit';
import { formatAmount } from '#lib/format.ts';
import { periodAround } from '#lib/day.ts';
import { daysDone, isActive, isDone } from '#lib/progress.ts';
import { targetOn } from '#lib/tracker.ts';
import { changeEntry, listEntries, undoEntry, type EntryChange } from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { chosenDay } from '#lib/server/chosen-day.ts';
import { FormError, parseAmount, parseTotal, text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const entries = listEntries(db(), userId, day);
	const active = listTrackers(db(), userId)
		.filter((tracker) => isActive(tracker, day))
		.map((tracker) => ({ tracker, days: entries.get(tracker.id) ?? new Map<string, number>() }));

	return {
		day,
		today,
		habits: active
			.filter(({ tracker }) => tracker.rule === 'at_least')
			.map(({ tracker, days }) => ({
				id: tracker.id,
				name: tracker.name,
				unit: tracker.unit,
				weekly: tracker.period === 'week',
				target: targetOn(tracker, day),
				amount: days.get(day) ?? 0,
				done: isDone(tracker, days, day),
				doneThisWeek: daysDone(tracker, days, periodAround(day, 'week')[0], day),
				doneEver: daysDone(tracker, days, tracker.startDay, day)
			}))
	};
};

/** Changes one total and tells the page what happened and how to undo it. */
async function change(
	{ locals, request, url }: RequestEvent,
	to: (before: number | null, amount: number | null) => number | null
) {
	const { id: userId, today } = signedIn(locals);
	const form = await request.formData();
	const trackerId = Number(text(form, 'tracker'));
	let amount: number | null;
	try {
		amount = text(form, 'amount') === '' ? null : parseAmount(text(form, 'amount'));
	} catch (error) {
		if (error instanceof FormError) return fail(400, { message: error.message });
		throw error;
	}
	const day = chosenDay(url, today);
	const undo = changeEntry(db(), userId, trackerId, day, (before) => to(before, amount));
	if (!undo) error(404, 'There is no such tracker on that day.');
	const { name, unit } = getTracker(db(), userId, trackerId)!;
	const total = undo.after === null ? 'cleared' : formatAmount(undo.after, unit);
	return { message: `${name}: ${total}`, undo };
}

export const actions: Actions = {
	/** Adds to the day's total. */
	add: (event) =>
		change(event, (before, amount) =>
			amount === null ? before : Math.round(((before ?? 0) + amount) * 100) / 100
		),
	/** Replaces the day's total. Without an amount it removes the entry. */
	set: (event) => change(event, (_before, amount) => amount),
	undo: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		try {
			const change: EntryChange = {
				trackerId: Number(text(form, 'tracker')),
				day: chosenDay(url, today),
				before: parseTotal(text(form, 'before')),
				after: parseTotal(text(form, 'after'))
			};
			const undone = undoEntry(db(), userId, change);
			return { message: undone ? 'Undone.' : 'It has changed since, so it wasn’t undone.' };
		} catch (error) {
			if (error instanceof FormError) return fail(400, { message: error.message });
			throw error;
		}
	}
};
