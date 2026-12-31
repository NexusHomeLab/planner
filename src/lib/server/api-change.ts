import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows } from '#lib/access.ts';
import { countsSteps, type Tracker } from '#lib/tracker.ts';
import { answerFor, kinds, levelFor } from './api.ts';
import { asText, explained, onlyFields, type Sent } from './api-log.ts';
import type { KeyUse } from './db/api-key.ts';
import {
	archiveTracker,
	countEntries,
	createTracker,
	deleteTracker,
	getTracker,
	listTrackers,
	restoreTracker,
	updateTracker
} from './db/tracker.ts';
import { oneLine } from './mood-form.ts';
import { isKind, parseChanges, parseNewTracker, type Kind } from './tracker-form.ts';

/*
 * What other apps and assistants can change about trackers, with the same limits as the pages. Every change answers
 * with the tracker before and after.
 */

/** Starts a habit, a budget or a goal today. */
export function addTracker(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	const { kind, period, steps, target } = sent;
	onlyFields(sent, [
		...['kind', 'name', 'unit', 'start', 'target', 'period', 'dueDay', 'steps', 'missingIsZero']
	]);
	if (!isKind(kind)) error(400, '“kind” is habit, budget or goal.');
	if (!allows(kind === 'budget' ? key.access.budgets : key.access.habits, 'change')) {
		error(403, `This key can’t create a ${kind}.`);
	}
	const hasSteps = Array.isArray(steps) ? steps.length > 0 : steps !== undefined;
	onlyApplying(
		sent,
		kind,
		period === 'week',
		hasSteps && sent.start === undefined && (target ?? null) === null
	);

	const form = formOf(sent);
	form.set('kind', kind);
	form.set('period', asText(period));
	if (steps !== undefined) {
		if (!Array.isArray(steps)) error(400, '“steps” is a list of names.');
		form.set('steps', steps.map((name) => textOf('steps', name)).join('\n'));
	}
	const tracker = explained(() => parseNewTracker(form));
	const id = explained(() => createTracker(db, key.user.id, tracker, today));
	return {
		tracker: id,
		before: null,
		after: answerFor(getTracker(db, key.user.id, id)!, today)
	};
}

/** Changes what was sent, and nothing else. A new target applies from today, so earlier days keep theirs. */
export function editTracker(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, [
		...['tracker', 'name', 'unit', 'start', 'target', 'dueDay', 'steps', 'missingIsZero']
	]);
	const tracker = findTracker(db, key, sent.tracker);
	const { id, rule, period, name, unit, start, dueDay, missingIsZero } = tracker;
	if (start === null && sent.start !== undefined) {
		error(400, '“start” is only for a goal that was created with one.');
	}
	onlyApplying(
		sent,
		kinds[rule],
		period === 'week',
		countsSteps(tracker) && (sent.target ?? null) === null
	);

	const target = tracker.targets.at(-1)?.amount;
	const form = formOf({
		name,
		unit,
		start: start ?? undefined,
		target,
		dueDay,
		missingIsZero,
		...sent
	});
	if (sent.steps !== undefined) addStepsTo(form, sent.steps, tracker);
	const changes = explained(() => parseChanges(form, tracker));
	if (sent.name === undefined) changes.name = name;
	if (sent.unit === undefined) changes.unit = unit;
	if (sent.target === undefined) changes.amount = null;
	explained(() => updateTracker(db, key.user.id, id, changes, today));
	return changed(db, key, today, tracker);
}

/** Archives a tracker, which keeps its history, or brings it back. */
export function setArchived(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['tracker', 'archived']);
	const { archived } = sent;
	if (typeof archived !== 'boolean') error(400, '“archived” is true or false.');
	const tracker = findTracker(db, key, sent.tracker);
	const change = archived ? archiveTracker : restoreTracker;
	explained(() => change(db, key.user.id, tracker.id, today));
	return changed(db, key, today, tracker);
}

/** Deletes a tracker for good, with everything logged for it. The name has to match, in case the id is a mistake. */
export function removeTracker(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['tracker', 'name']);
	const tracker = findTracker(db, key, sent.tracker, 'delete');
	const { id, name } = tracker;
	if (textOf('name', sent.name) !== oneLine(name)) {
		error(400, '“name” has to be the name of that tracker. Nothing was deleted.');
	}
	const before = { ...answerFor(tracker, today), daysLogged: countEntries(db, key.user.id, id) };
	deleteTracker(db, key.user.id, id);
	return { tracker: id, name, before, after: null };
}

/** What the key can't read is as good as missing. */
function findTracker(
	db: DatabaseSync,
	key: KeyUse,
	id: unknown,
	needed: 'change' | 'delete' = 'change'
): Tracker {
	const tracker = listTrackers(db, key.user.id).find((tracker) => tracker.id === id);
	const level = tracker ? levelFor(key, tracker) : 'none';
	if (!tracker || level === 'none') error(404, 'There is no such tracker.');
	if (!allows(level, needed)) error(403, `This key can’t ${needed} that tracker.`);
	return tracker;
}

const changed = (db: DatabaseSync, key: KeyUse, today: string, before: Tracker) => ({
	tracker: before.id,
	before: answerFor(before, today),
	after: answerFor(getTracker(db, key.user.id, before.id)!, today)
});

/** With an id, a step gets a new name, or is removed if that's empty. Without one, it's new. */
function addStepsTo(form: FormData, steps: unknown, tracker: Tracker): void {
	if (!Array.isArray(steps)) error(400, '“steps” is a list.');
	const added: string[] = [];
	for (const step of steps as unknown[]) {
		if (typeof step !== 'object' || !step)
			error(400, 'A step has a “name”, and an “id” if it’s there.');
		onlyFields(step as Sent, ['id', 'name']);
		const { id, name = null } = step as Sent;
		const newName = textOf('name', name);
		if (id === undefined) {
			if (!newName) error(400, 'A new step needs a name.');
			added.push(newName);
			continue;
		}
		const old = tracker.steps.find((step) => step.id === id);
		if (!old) error(400, 'This goal has no step with that id. Leave the id out to add one.');
		if (!newName && old.finishedDay)
			error(400, `“${old.name}” is finished, so it can’t be removed.`);
		form.set(`step-${old.id}`, newName);
	}
	form.set('steps', added.join('\n'));
}

/** The page doesn't show a field that doesn't apply. Here it's refused, so nobody thinks it was saved. */
function onlyApplying(sent: Sent, kind: Kind, weekly: boolean, onlySteps: boolean): void {
	const [what, fields] = {
		habit: weekly
			? ['a habit with a number of days a week', ['period', 'name', 'target']]
			: ['a daily habit', ['period', 'name', 'target', 'unit']],
		budget: ['a budget', ['period', 'name', 'target', 'unit', 'missingIsZero']],
		goal: onlySteps
			? ['a goal without an amount', ['name', 'dueDay', 'steps']]
			: ['a goal with an amount', ['name', 'dueDay', 'start', 'target', 'unit', 'steps']]
	}[kind] as [string, string[]];
	const other = Object.keys(sent).find((field) => !['kind', 'tracker', ...fields].includes(field));
	if (other) error(400, `“${other}” doesn’t apply to ${what}.`);
}

/** What was sent, as the form on the page sends it. */
function formOf({ name, unit, start, target, dueDay, missingIsZero = false }: Sent): FormData {
	if (typeof missingIsZero !== 'boolean') error(400, '“missingIsZero” is true or false.');
	const form = new FormData();
	form.set('name', textOf('name', name));
	form.set('unit', textOf('unit', unit));
	form.set('amount', asText(target));
	if (start !== undefined) {
		form.set('way', 'number');
		form.set('start', asText(start));
	}
	form.set('dueDay', textOf('dueDay', dueDay ?? undefined));
	if (missingIsZero) form.set('missingIsZero', 'on');
	return form;
}

/** On one line, as in the fields on the page. Something else than a text would look like an empty one. */
export function textOf(field: string, value: unknown = ''): string {
	if (typeof value !== 'string') error(400, `“${field}” needs text.`);
	return oneLine(value);
}
