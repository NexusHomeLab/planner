import { error, fail, type RequestEvent } from '@sveltejs/kit';
import { formatAmount } from '#lib/format.ts';
import { whyNot } from '#lib/goal.ts';
import { chosenDay, usableDay } from './chosen-day.ts';
import { changeEntry, changeStep, undoEntry, type EntryChange } from './db/entry.ts';
import { db } from './db/index.ts';
import { getTracker, listTrackers } from './db/tracker.ts';
import { signedIn } from './signed-in.ts';
import { FormError, parseAmount, parseTotal, text } from './tracker-form.ts';

/* What the forms on Today, on a habit and on Goals do in the same way. */

/** The day a form was filled in for. The address only names a day in the past, so that today doesn't get stuck there. */
export function formDay(form: FormData, url: URL, today: string): string {
	const value = text(form, 'day');
	if (!value) return chosenDay(url, today);
	return usableDay(value, today) ?? error(404, 'There is nothing to see on that day.');
}

/** Shows what's wrong with a form. Other errors aren't the person's to fix. */
export function explain(error: unknown) {
	if (error instanceof FormError) return fail(400, { message: error.message });
	throw error;
}

/** Replaces the day's total, and tells the page what happened and how to undo it. Without an amount it removes the entry. */
export async function setTotal({ locals, request, url }: RequestEvent) {
	const { id: userId, today } = signedIn(locals);
	const form = await request.formData();
	const day = formDay(form, url, today);
	const typed = text(form, 'amount');
	let amount: number | null;
	try {
		amount = typed === '' ? null : parseAmount(typed);
	} catch (error) {
		return explain(error);
	}
	const trackerId = Number(text(form, 'tracker'));
	const undo = changeEntry(db(), userId, trackerId, day, () => amount);
	if (!undo) error(404, 'There is no such tracker on that day.');

	const { name, unit, rule } = getTracker(db(), userId, trackerId)!;
	if (undo.after === null) return { message: `${name}: cleared`, undo };
	const done = rule === 'at_least' && !unit && undo.after > 0;
	return { message: `${name}: ${done ? 'done' : formatAmount(undo.after, unit)}`, undo };
}

/** Marks a step as finished on the day the page shows, or takes that back. */
export async function step({ locals, request, url }: RequestEvent, finish: boolean) {
	const { id: userId, today } = signedIn(locals);
	const form = await request.formData();
	const day = formDay(form, url, today);
	const stepId = Number(text(form, 'step'));
	const goal = listTrackers(db(), userId).find(({ steps }) =>
		steps.some(({ id }) => id === stepId)
	);
	const found = goal?.steps.find(({ id }) => id === stepId);
	const refusal = goal && found && whyNot(goal, found, finish, today);
	if (refusal) return fail(409, { message: refusal });
	const changed = changeStep(db(), userId, stepId, finish ? null : day, finish ? day : null);
	if (!changed) return fail(409, { message: 'That step has changed since. Nothing was saved.' });
	return finish
		? { message: 'Step finished.', undoStep: { stepId, day } }
		: { message: 'Step marked as not finished.' };
}

/** Puts back what a form replaced. */
export async function undo({ locals, request, url }: RequestEvent) {
	const { id: userId, today } = signedIn(locals);
	const form = await request.formData();
	try {
		const change: EntryChange = {
			trackerId: Number(text(form, 'tracker')),
			day: formDay(form, url, today),
			before: parseTotal(text(form, 'before')),
			after: parseTotal(text(form, 'after')),
			corrected: text(form, 'corrected') === 'true'
		};
		const undone = undoEntry(db(), userId, change);
		return { message: undone ? 'Undone.' : 'It has changed since, so it wasn’t undone.' };
	} catch (error) {
		return explain(error);
	}
}
