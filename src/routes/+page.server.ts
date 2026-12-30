import { error, fail } from '@sveltejs/kit';
import { formatAmount } from '#lib/format.ts';
import { addDays, periodAround } from '#lib/day.ts';
import { budgetProgress, daysDone, goalProgress, isActive, isDone } from '#lib/progress.ts';
import type { LabelKind } from '#lib/mood.ts';
import { onTrack } from '#lib/review.ts';
import { targetOn } from '#lib/tracker.ts';
import {
	changeEntry,
	changeStep,
	listEntries,
	undoEntry,
	type EntryChange
} from '#lib/server/db/entry.ts';
import { db } from '#lib/server/db/index.ts';
import { listChoices, listMoods, removeMood, setMood } from '#lib/server/db/mood.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { parseMood, saveLabels } from '#lib/server/mood-form.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { chosenDay, usableDay } from '#lib/server/chosen-day.ts';
import { FormError, parseAmount, parseTotal, text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const entries = listEntries(db(), userId, day);
	const active = listTrackers(db(), userId)
		.filter((tracker) => isActive(tracker, day))
		.map((tracker) => ({ tracker, days: entries.get(tracker.id) ?? new Map<string, number>() }));

	const [monthStart, monthEnd] = periodAround(day, 'month');
	const moods = listMoods(db(), userId, monthStart, monthEnd < today ? monthEnd : today);
	const choices = {
		feeling: listChoices(db(), userId, 'feeling', day),
		tag: listChoices(db(), userId, 'tag', day)
	};
	const mood = moods.get(day);
	return {
		day,
		today,
		/** Null where there's nothing to open: `chosenDay` has the same limits. */
		dayBefore: usableDay(addDays(day, -1), today) ?? null,
		dayAfter: usableDay(addDays(day, 1), today) ?? null,
		habits: active
			.filter(({ tracker }) => tracker.rule === 'at_least')
			.map(({ tracker, days }) => ({
				id: tracker.id,
				name: tracker.name,
				unit: tracker.unit,
				weekly: tracker.period === 'week',
				/** Otherwise it's only done or not. */
				hasAmount:
					tracker.period !== 'week' && (targetOn(tracker, day) !== 1 || tracker.unit !== ''),
				target: targetOn(tracker, day),
				/** Null when nothing was logged, which isn't the same as 0. */
				amount: days.get(day) ?? null,
				done: isDone(tracker, days, day),
				doneThisWeek: daysDone(tracker, days, periodAround(day, 'week')[0], day),
				onTrack: onTrack({ tracker, entries: days }, day)
			})),
		budgets: active
			.filter(({ tracker }) => tracker.rule === 'under')
			.map(({ tracker, days }) => {
				const { id, name, unit, period } = tracker;
				const { used, limit, pace } = budgetProgress(tracker, days, day);
				return {
					id,
					name,
					unit,
					period,
					value: used,
					target: limit,
					pace,
					/** What was logged on this day alone, or null. */
					amount: days.get(day) ?? null
				};
			}),
		goals: active
			.filter(({ tracker }) => tracker.rule === 'reach')
			.map(({ tracker, days }) => {
				const { id, name, unit, steps } = tracker;
				const { reached, target, pace, daysLeft, nextStep } = goalProgress(tracker, days, day);
				return {
					id,
					name,
					unit,
					value: reached,
					target,
					pace,
					daysLeft,
					amount: days.get(day) ?? null,
					hasSteps: steps.length > 0,
					steps: steps.length
						? { next: nextStep, finishedThatDay: steps.filter((step) => step.finishedDay === day) }
						: undefined
				};
			}),
		mood: mood ? { value: mood.value, note: mood.note } : null,
		choices,
		monthEnd,
		monthMoods: Object.fromEntries([...moods].map(([day, { value }]) => [day, value]))
	};
};

/** The day a form was filled in for. The address only names a day in the past, so that today doesn't get stuck there. */
function formDay(form: FormData, url: URL, today: string): string {
	const value = text(form, 'day');
	if (!value) return chosenDay(url, today);
	return usableDay(value, today) ?? error(404, 'There is nothing to see on that day.');
}

/** Shows what's wrong with a form. Other errors aren't the person's to fix. */
function explain(error: unknown) {
	if (error instanceof FormError) return fail(400, { message: error.message });
	throw error;
}

/** Replaces the day's total, and tells the page what happened and how to undo it. Without an amount it removes the entry. */
async function setTotal({ locals, request, url }: RequestEvent) {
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
async function step({ locals, request, url }: RequestEvent, finish: boolean) {
	const { id: userId, today } = signedIn(locals);
	const form = await request.formData();
	const day = formDay(form, url, today);
	const stepId = Number(text(form, 'step'));
	const changed = changeStep(db(), userId, stepId, finish ? null : day, finish ? day : null);
	if (!changed) return fail(409, { message: 'That step has changed since. Nothing was saved.' });
	return finish
		? { message: 'Step finished.', undoStep: { stepId, day } }
		: { message: 'Step marked as not finished.' };
}

export const actions: Actions = {
	set: setTotal,
	finishStep: (event) => step(event, true),
	reopenStep: (event) => step(event, false),
	undo: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		try {
			const change: EntryChange = {
				trackerId: Number(text(form, 'tracker')),
				day: formDay(form, url, today),
				before: parseTotal(text(form, 'before')),
				after: parseTotal(text(form, 'after'))
			};
			const undone = undoEntry(db(), userId, change);
			return { message: undone ? 'Undone.' : 'It has changed since, so it wasn’t undone.' };
		} catch (error) {
			return explain(error);
		}
	},
	setMood: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const form = await request.formData();
		const day = formDay(form, url, today);
		try {
			const names = (kind: LabelKind) =>
				listChoices(db(), userId, kind, day).map(({ name }) => name);
			const mood = parseMood(form, { feelings: names('feeling'), tags: names('tag') });
			setMood(db(), userId, day, mood);
			return { message: 'Mood saved.' };
		} catch (error) {
			return explain(error);
		}
	},
	removeMood: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		removeMood(db(), userId, formDay(await request.formData(), url, today));
		return { message: 'Mood removed.' };
	},
	setLabels: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const form = await request.formData();
		const kind = text(form, 'kind') === 'feeling' ? 'feeling' : 'tag';
		try {
			saveLabels(db(), userId, kind, form);
			return { message: kind === 'feeling' ? 'Feelings saved.' : 'Tags saved.' };
		} catch (error) {
			return explain(error);
		}
	}
};
