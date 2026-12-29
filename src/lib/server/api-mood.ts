import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows, type Access } from '#lib/access.ts';
import { periodAround } from '#lib/day.ts';
import { asText, dayOf, explained, onlyFields, type Sent } from './api-log.ts';
import type { KeyUse } from './db/api-key.ts';
import { listLabels, listMoods, removeMood } from './db/mood.ts';
import { getWeeklyChange, setWeeklyChange } from './db/weekly-change.ts';
import { oneLine, parseWeeklyChange, saveLabels } from './mood-form.ts';

/*
 * What other apps and assistants can change about moods, feelings, tags and notes, apart from logging them. The limits
 * are the same as on the pages, and every change answers with what was there before and after.
 */

/** A day's line goes with its mood, so the key needs a right to both. That doesn't depend on whether there is a line. */
export const canDeleteMood = ({ mood, notes }: Access) =>
	allows(mood, 'delete') && allows(notes, 'log');

/** Leaves a day without a mood. */
export function deleteMood(db: DatabaseSync, { user, access }: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['day']);
	if (!canDeleteMood(access)) {
		error(403, 'This key can’t delete moods. It needs that right, and one to log written notes.');
	}
	if (sent.day === undefined) error(400, 'Send the “day”, also for today.');
	const day = dayOf(sent, today);
	const before = listMoods(db, user.id, day, day).get(day);
	if (!before) error(404, 'There is no mood on that day.');
	removeMood(db, user.id, day);
	return { day, before, after: null };
}

/** Changes the list of feelings or tags to choose from. Past days keep a name that's taken off it. */
export function editLabels(db: DatabaseSync, { user, access }: KeyUse, _: string, sent: Sent) {
	onlyFields(sent, ['kind', 'add', 'rename', 'remove']);
	if (!allows(access.mood, 'change')) error(403, 'This key can’t change feelings and tags.');
	const { kind } = sent;
	if (kind !== 'feeling' && kind !== 'tag') error(400, '“kind” is feeling or tag.');

	const labels = listLabels(db, user.id, kind);
	const form = new FormData();
	const change = (old: unknown, name: string) => {
		const label = labels.find(({ name }) => name.toLowerCase() === nameOf(old).toLowerCase());
		if (!label) error(400, `There is no ${kind} “${nameOf(old)}” on the list.`);
		if (form.has(`label-${label.id}`)) error(400, `Change “${label.name}” only once.`);
		form.set(`label-${label.id}`, name);
	};
	for (const name of listOf(sent, 'remove')) change(name, '');
	for (const pair of listOf(sent, 'rename')) {
		const { from, to, ...others } = Object(pair) as Sent;
		if (Object.keys(others).length) error(400, '“rename” is a list with “from” and “to”.');
		change(from, nameOf(to));
	}
	form.set('added', listOf(sent, 'add').map(nameOf).join('\n'));
	explained(() => saveLabels(db, user.id, kind, form));

	const field = kind === 'feeling' ? 'feelings' : 'tags';
	const names = (labels: { name: string }[]) => ({ [field]: labels.map(({ name }) => name) });
	return { kind, before: names(labels), after: names(listLabels(db, user.id, kind)) };
}

/**
 * Sets what the person wants to do differently, from this week on, or clears it. It's called `note` so that its text
 * stays out of the record, like a mood's.
 */
export function changeWeek(db: DatabaseSync, { user, access }: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['note']);
	if (!allows(access.notes, 'change')) error(403, 'This key can’t set the change for the week.');
	if (typeof sent.note !== 'string') error(400, '“note” is a text, or "" to clear it.');
	const text = sent.note;
	const note = explained(() => parseWeeklyChange(text));
	if (!note && !allows(access.notes, 'delete')) {
		error(403, 'This key can set the change for the week, but not clear it.');
	}
	const [week] = periodAround(today, 'week');
	const before = { note: getWeeklyChange(db, user.id, week) };
	setWeeklyChange(db, user.id, week, note);
	return { week, before, after: { note } };
}

function listOf(sent: Sent, field: string): unknown[] {
	const list = sent[field] ?? [];
	if (!Array.isArray(list)) error(400, `“${field}” is a list.`);
	return list;
}

/** On one line, because the form has one name on each. An empty one would take a name off the list. */
function nameOf(value: unknown): string {
	const name = oneLine(asText(value));
	if (!name) error(400, 'A name can’t be empty.');
	return name;
}
