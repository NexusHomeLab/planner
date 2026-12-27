import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows } from '#lib/access.ts';
import { answerFor } from './api.ts';
import { asText, explained, onlyFields, type Sent } from './api-log.ts';
import type { KeyUse } from './db/api-key.ts';
import { createTracker, getTracker } from './db/tracker.ts';
import { oneLine } from './mood-form.ts';
import { isKind, parseNewTracker, type Kind } from './tracker-form.ts';

/*
 * What other apps and assistants can change about trackers, with the same limits as the pages. Every change answers
 * with the tracker before and after. Nothing can be deleted for good.
 */

/** Starts a habit, a budget or a goal today. */
export function addTracker(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	const { kind, period, steps } = sent;
	onlyFields(sent, [
		...['kind', 'name', 'unit', 'target', 'period', 'dueDay', 'steps', 'missingIsZero']
	]);
	if (!isKind(kind)) error(400, '“kind” is habit, budget or goal.');
	if (!allows(kind === 'budget' ? key.access.budgets : key.access.habits, 'change')) {
		error(403, `This key can’t create a ${kind}.`);
	}
	onlyApplying(sent, kind, period === 'week', steps !== undefined);

	const form = formOf(sent);
	form.set('kind', kind);
	form.set('period', asText(period));
	if (steps !== undefined) {
		if (!Array.isArray(steps)) error(400, '“steps” is a list of names.');
		form.set('steps', steps.map((name) => textOf('steps', name)).join('\n'));
	}
	const tracker = explained(() => parseNewTracker(form));
	const id = createTracker(db, key.user.id, tracker, today);
	return {
		tracker: id,
		before: null,
		after: answerFor(getTracker(db, key.user.id, id)!, today)
	};
}

/** The page doesn't show a field that doesn't apply. Here it's refused, so nobody thinks it was saved. */
function onlyApplying(sent: Sent, kind: Kind, weekly: boolean, hasSteps: boolean): void {
	const [what, fields] = {
		habit: weekly
			? ['a habit with a number of days a week', ['period', 'name', 'target']]
			: ['a daily habit', ['period', 'name', 'target', 'unit']],
		budget: ['a budget', ['period', 'name', 'target', 'unit', 'missingIsZero']],
		goal: hasSteps
			? ['a goal with steps', ['name', 'dueDay', 'steps']]
			: ['a goal with an amount', ['name', 'dueDay', 'target', 'unit']]
	}[kind] as [string, string[]];
	const other = Object.keys(sent).find((field) => field !== 'kind' && !fields.includes(field));
	if (other) error(400, `“${other}” doesn’t apply to ${what}. Use: ${fields.join(', ')}.`);
}

/** What was sent, as the form on the page sends it. */
function formOf({ name, unit, target, dueDay, missingIsZero = false }: Sent): FormData {
	if (typeof missingIsZero !== 'boolean') error(400, '“missingIsZero” is true or false.');
	const form = new FormData();
	form.set('name', textOf('name', name));
	form.set('unit', textOf('unit', unit));
	form.set('amount', asText(target));
	form.set('dueDay', textOf('dueDay', dueDay ?? undefined));
	if (missingIsZero) form.set('missingIsZero', 'on');
	return form;
}

/** On one line, as in the fields on the page. Something else than a text would look like an empty one. */
function textOf(field: string, value: unknown = ''): string {
	if (typeof value !== 'string') error(400, `“${field}” needs text.`);
	return oneLine(value);
}
