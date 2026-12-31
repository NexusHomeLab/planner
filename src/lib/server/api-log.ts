import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows } from '#lib/access.ts';
import { whyNot } from '#lib/goal.ts';
import type { LabelKind, Mood } from '#lib/mood.ts';
import { isActive } from '#lib/progress.ts';
import type { View } from '#lib/review.ts';
import { countsSteps, type Tracker } from '#lib/tracker.ts';
import { levelFor } from './api.ts';
import { usableDay } from './chosen-day.ts';
import type { KeyUse } from './db/api-key.ts';
import { changeEntry, changeStep } from './db/entry.ts';
import { listLabels, listMoods, setMood } from './db/mood.ts';
import { listTrackers } from './db/tracker.ts';
import { parseMood } from './mood-form.ts';
import { FormError, parseAmount } from './tracker-form.ts';

/*
 * What other apps and assistants can log, with the same limits as the pages. Every change answers with what was there
 * before and after. docs/api.md describes it.
 */

/** What an app sent. Nothing about it is certain. */
export type Sent = Record<string, unknown>;

/**
 * Replaces a day's total with `set`, or adds `add` to it. A `set` doesn't replace a correction, unless the person asked
 * for it.
 */
export function logAmount(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['tracker', 'day', 'set', 'add', 'asked']);
	const day = dayOf(sent, today);
	const tracker = findTracker(db, key, day, ({ id }) => id === sent.tracker);
	if (countsSteps(tracker)) error(400, 'This goal has steps. Finish one of those instead.');
	if (tracker.start !== null && sent.add !== undefined) {
		error(400, 'This goal is about a number that’s measured. Send it as “set”.');
	}
	if ((sent.set === undefined) === (sent.add === undefined)) {
		error(400, 'Send either “set” or “add”.');
	}
	const { asked = false } = sent;
	if (typeof asked !== 'boolean') error(400, '“asked” is true or false.');
	// The only way back to a day without an entry, after logging by mistake.
	const amount =
		sent.set === null ? null : explained(() => parseAmount(asText(sent.set ?? sent.add)));
	const isTotal = sent.add === undefined;
	const { before, after, kept } = changeEntry(
		db,
		key.user.id,
		tracker.id,
		day,
		(before) =>
			isTotal || amount === null ? amount : Math.round(((before ?? 0) + amount) * 100) / 100,
		{ name: key.name, time: Date.now(), asked, isTotal }
	)!;
	const { id, name, unit } = tracker;
	return { tracker: id, name, unit, day, before, after, ...(kept && { correctionKept: true }) };
}

/** Marks a step of a goal as finished on a day, or as not finished. The answer has the days it was finished. */
export function logStep(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['step', 'day', 'finished']);
	const day = dayOf(sent, today);
	const { finished } = sent;
	if (typeof finished !== 'boolean') error(400, '“finished” is true or false.');
	const goal = findTracker(db, key, day, ({ steps }) => steps.some(({ id }) => id === sent.step));
	const found = goal.steps.find(({ id }) => id === sent.step)!;
	const { id, name, finishedDay: before } = found;
	// A step that's already finished keeps its day, so sending it again changes nothing.
	const after = finished ? (before ?? day) : null;
	const refusal = after !== before && whyNot(goal, found, finished, today);
	if (refusal) error(409, refusal);
	if (after !== before && !changeStep(db, key.user.id, id, before, after)) {
		error(404, 'There is no such thing to log on that day.');
	}
	return { step: id, name, goal: goal.name, before, after };
}

/** Saves a day's mood. What isn't sent stays as it is. */
export function logMood(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['day', 'value', 'feelings', 'tags', 'note']);
	const { user, access } = key;
	if (!allows(access.mood, 'log')) error(403, 'This key can’t log moods.');
	if (sent.note !== undefined && !allows(access.notes, 'log'))
		error(403, 'This key can’t log notes.');
	const day = dayOf(sent, today);
	const before = listMoods(db, user.id, day, day).get(day);

	const allowed = {
		feelings: names(db, user.id, 'feeling', sent.feelings, before?.feelings),
		tags: names(db, user.id, 'tag', sent.tags, before?.tags)
	};
	const form = new FormData();
	form.set('mood', asText(sent.value === undefined ? before?.value : sent.value));
	if (sent.note !== undefined && typeof sent.note !== 'string') error(400, '“note” is a text.');
	form.set('note', sent.note ?? before?.note ?? '');
	for (const name of allowed.feelings) form.append('feeling', name);
	for (const name of allowed.tags) form.append('tag', name);
	const after = explained(() => parseMood(form, allowed));
	setMood(db, user.id, day, after);

	/** Without the note if the key can't read it, not even that there is one. */
	const shown = ({ note, ...mood }: Mood) => (access.notes === 'none' ? mood : { ...mood, note });
	return { day, before: before ? shown(before) : null, after: shown(after) };
}

/** What the key can't read is as good as missing. What it can only read is refused. */
function findTracker(
	db: DatabaseSync,
	key: KeyUse,
	day: string,
	matches: (tracker: Tracker) => boolean
): Tracker {
	const tracker = listTrackers(db, key.user.id).find(matches);
	const level = tracker ? levelFor(key, tracker) : 'none';
	if (!tracker || level === 'none' || !isActive(tracker, day)) {
		error(404, 'There is no such thing to log on that day.');
	}
	if (!allows(level, 'log')) error(403, 'This key can read that, but not log it.');
	return tracker;
}

/** The feelings or tags that were sent, as they're written on the person's list, or else the ones the day has. */
function names(
	db: DatabaseSync,
	userId: number,
	kind: LabelKind,
	sent: unknown,
	onDay: string[] = []
): string[] {
	if (sent === undefined) return onDay;
	if (!Array.isArray(sent)) error(400, `“${kind}s” is a list of names.`);
	const choices = [...listLabels(db, userId, kind).map(({ name }) => name), ...onDay];
	const chosen = sent.map((name) => {
		const choice = choices.find((choice) => choice.toLowerCase() === asText(name).toLowerCase());
		if (!choice)
			error(400, `There is no ${kind} “${asText(name)}”. Choose from: ${choices.join(', ')}.`);
		return choice;
	});
	// Each one once. A long list of repeats would also keep the app busy for everyone.
	return [...new Set(chosen)];
}

export function dayOf({ day }: Sent, today: string): string {
	if (day === undefined) return today;
	const usable = usableDay(asText(day), today);
	if (!usable) error(400, '“day” is a real day such as 2026-07-08, from 2000 until today.');
	return usable;
}

export const views: View[] = ['week', 'month', 'year'];
export function viewOf(by: unknown): View {
	const view = by === undefined ? 'week' : views.find((view) => view === by);
	if (!view) error(400, '“by” is week, month or year.');
	return view;
}

/** Shortcuts often send a number as text. */
export const asText = (value: unknown) =>
	typeof value === 'number' || typeof value === 'string' ? String(value).trim() : '';

/** So that a field with a typing error isn't ignored without a word. */
export function onlyFields(sent: Sent, fields: string[]): void {
	const other = Object.keys(sent).find((field) => !fields.includes(field));
	if (other === undefined) return;
	const use = fields.length ? `Use: ${fields.join(', ')}.` : 'Send nothing.';
	error(400, `There is no field “${other}”. ${use}`);
}

/** Turns what's wrong with a form into an answer. */
export function explained<T>(parse: () => T): T {
	try {
		return parse();
	} catch (problem) {
		if (problem instanceof FormError) error(400, problem.message);
		throw problem;
	}
}

/** The JSON object in a request, or nothing if it's something else. */
export async function readSent(request: Request): Promise<Sent | undefined> {
	const sent: unknown = await request.json().catch(() => undefined);
	const isObject = typeof sent === 'object' && sent !== null && !Array.isArray(sent);
	return isObject ? (sent as Sent) : undefined;
}
