import { error, fail } from '@sveltejs/kit';
import { formatAmount } from '#lib/format.ts';
import { periodAround } from '#lib/day.ts';
import { budgetProgress, daysDone, goalProgress, isActive, isDone } from '#lib/progress.ts';
import type { Label, Mood } from '#lib/mood.ts';
import { onTrack } from '#lib/review.ts';
import { targetOn } from '#lib/tracker.ts';
import {
	changeEntry,
	changeStep,
	listEntries,
	undoEntry,
	type EntryChange
} from '#lib/server/db/entry.ts';
import { listEvents } from '#lib/server/db/event.ts';
import { db } from '#lib/server/db/index.ts';
import { changeLabels, listLabels, listMoods, removeMood, setMood } from '#lib/server/db/mood.ts';
import { getTracker, listTrackers } from '#lib/server/db/tracker.ts';
import { parseLabels, parseMood } from '#lib/server/mood-form.ts';
import { getWeeklyChange } from '#lib/server/db/weekly-change.ts';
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

	const [monthStart, monthEnd] = periodAround(day, 'month');
	const moods = listMoods(db(), userId, monthStart, monthEnd);
	const labels = {
		feeling: listLabels(db(), userId, 'feeling'),
		tag: listLabels(db(), userId, 'tag')
	};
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
				onTrack: onTrack({ tracker, entries: days }, day)
			})),
		budgets: active
			.filter(({ tracker }) => tracker.rule === 'under')
			.map(({ tracker, days }) => {
				const { id, name, unit, period } = tracker;
				const { used, limit, pace } = budgetProgress(tracker, days, day);
				return { id, name, unit, period, value: used, target: limit, pace };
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
					hasSteps: steps.length > 0,
					steps: steps.length
						? { next: nextStep, finishedThatDay: steps.filter((step) => step.finishedDay === day) }
						: undefined
				};
			}),
		weeklyChange: getWeeklyChange(db(), userId, periodAround(day, 'week')[0]),
		events: listEvents(db(), userId, day, day),
		mood: moods.get(day) ?? null,
		choices: choicesFor(labels.feeling, labels.tag, moods.get(day)),
		labels,
		monthEnd,
		monthMoods: Object.fromEntries([...moods].map(([day, { value }]) => [day, value])),
		// Goals with steps have no amounts.
		totals: active
			.filter(({ tracker }) => tracker.steps.length === 0)
			.map(({ tracker, days }) => ({
				id: tracker.id,
				name: tracker.name,
				logged: days.has(day) ? formatAmount(days.get(day)!, tracker.unit) : null
			}))
	};
};

/** The feelings and tags to choose from, and any the day already has. */
function choicesFor(feelings: Label[], tags: Label[], mood: Mood | undefined) {
	const names = (own: Label[], onDay: string[] = []) => [
		...new Set([...own.map(({ name }) => name), ...onDay])
	];
	return { feelings: names(feelings, mood?.feelings), tags: names(tags, mood?.tags) };
}

/** Shows what's wrong with a form. Other errors aren't the person's to fix. */
function explain(error: unknown) {
	if (error instanceof FormError) return fail(400, { message: error.message });
	throw error;
}

/** Changes the day's total, and tells the page what happened and how to undo it. */
async function change({ locals, request, url }: RequestEvent, adding: boolean) {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const form = await request.formData();
	const typed = text(form, 'amount');
	let amount: number | null;
	try {
		amount = typed === '' && !adding ? null : parseAmount(typed);
	} catch (error) {
		return explain(error);
	}
	const trackerId = Number(text(form, 'tracker'));
	const undo = changeEntry(db(), userId, trackerId, day, (before) =>
		adding && amount !== null ? Math.round(((before ?? 0) + amount) * 100) / 100 : amount
	);
	if (!undo) error(404, 'There is no such tracker on that day.');

	const { name, unit, rule } = getTracker(db(), userId, trackerId)!;
	if (undo.after === null) return { message: `${name}: cleared`, undo };
	if (adding && amount !== null && rule !== 'at_least') {
		return { message: `${name}: added ${formatAmount(amount, unit)}`, undo };
	}
	const done = rule === 'at_least' && !unit && undo.after > 0;
	return { message: `${name}: ${done ? 'done' : formatAmount(undo.after, unit)}`, undo };
}

/** Marks a step as finished on the day the page shows, or takes that back. */
async function step({ locals, request, url }: RequestEvent, finish: boolean) {
	const { id: userId, today } = signedIn(locals);
	const day = chosenDay(url, today);
	const stepId = Number(text(await request.formData(), 'step'));
	const changed = changeStep(db(), userId, stepId, finish ? null : day, finish ? day : null);
	if (!changed) return fail(409, { message: 'That step has changed since. Nothing was saved.' });
	return finish
		? { message: 'Step finished.', undoStep: { stepId, day } }
		: { message: 'Step marked as not finished.' };
}

export const actions: Actions = {
	/** Adds to the day's total. */
	add: (event) => change(event, true),
	/** Replaces the day's total. Without an amount it removes the entry. */
	set: (event) => change(event, false),
	finishStep: (event) => step(event, true),
	reopenStep: (event) => step(event, false),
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
			return explain(error);
		}
	},
	setMood: async ({ locals, request, url }) => {
		const { id: userId, today } = signedIn(locals);
		const day = chosenDay(url, today);
		const form = await request.formData();
		try {
			const old = listMoods(db(), userId, day, day).get(day);
			const choices = choicesFor(
				listLabels(db(), userId, 'feeling'),
				listLabels(db(), userId, 'tag'),
				old
			);
			setMood(db(), userId, day, parseMood(form, choices));
			return { message: 'Mood saved.' };
		} catch (error) {
			return explain(error);
		}
	},
	removeMood: ({ locals, url }) => {
		const { id: userId, today } = signedIn(locals);
		removeMood(db(), userId, chosenDay(url, today));
		return { message: 'Mood removed.' };
	},
	setLabels: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const form = await request.formData();
		const kind = text(form, 'kind') === 'feeling' ? 'feeling' : 'tag';
		try {
			const changes = parseLabels(form, listLabels(db(), userId, kind));
			const taken = changeLabels(db(), userId, kind, changes);
			if (taken) {
				throw new FormError(
					`Past days already use “${taken}”. Add it as a new name to bring it back.`
				);
			}
			return { message: kind === 'feeling' ? 'Feelings saved.' : 'Tags saved.' };
		} catch (error) {
			return explain(error);
		}
	}
};
