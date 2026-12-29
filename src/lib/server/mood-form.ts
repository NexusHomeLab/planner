import type { DatabaseSync } from 'node:sqlite';
import { moods, type Label, type LabelKind, type Mood } from '#lib/mood.ts';
import { changeLabels, listLabels, type LabelChanges } from './db/mood.ts';
import { FormError, text } from './tracker-form.ts';

/** `allowed` holds what there is to choose from. Anything else is left out. */
export function parseMood(form: FormData, allowed: Pick<Mood, 'feelings' | 'tags'>): Mood {
	const value = Number(text(form, 'mood'));
	if (!Number.isInteger(value) || value < 1 || value > moods.length) {
		throw new FormError('Choose a mood first.');
	}
	const note = oneLine(text(form, 'note'));
	if (note.length > 140) throw new FormError('The line can have at most 140 characters.');
	const chosen = (field: string, names: string[]) =>
		names.filter((name) => form.getAll(field).includes(name));
	return {
		value,
		note,
		feelings: chosen('feeling', allowed.feelings),
		tags: chosen('tag', allowed.tags)
	};
}

/** `labels` are the ones on the list now. New ones are one per line, and repeated ones are left out. */
export function parseLabels(form: FormData, labels: Label[]): LabelChanges {
	const names = new Map(
		labels
			.filter(({ id }) => form.has(`label-${id}`))
			.map(({ id }) => [id, oneLine(text(form, `label-${id}`))])
	);
	const taken = new Set<string>();
	for (const { id, name: old } of labels) {
		const name = names.get(id) ?? old;
		if (!name) continue;
		if (taken.has(name.toLowerCase())) throw new FormError(`“${name}” is on the list twice.`);
		taken.add(name.toLowerCase());
	}
	const added: string[] = [];
	for (const line of text(form, 'added').split('\n')) {
		const name = oneLine(line);
		if (!name || taken.has(name.toLowerCase())) continue;
		taken.add(name.toLowerCase());
		added.push(name);
	}
	if ([...names.values(), ...added].some((name) => name.length > 30)) {
		throw new FormError('A name can have at most 30 characters.');
	}
	if (taken.size > 30) throw new FormError('A list can have at most 30 names.');
	return { names, added };
}

/** Changes the person's list as the form says. */
export function saveLabels(
	db: DatabaseSync,
	userId: number,
	kind: LabelKind,
	form: FormData
): void {
	const taken = changeLabels(db, userId, kind, parseLabels(form, listLabels(db, userId, kind)));
	if (taken) {
		throw new FormError(`Past days already use “${taken}”. Add it as a new name to bring it back.`);
	}
}

/** What the person wants to do differently this week, or '' for nothing. */
export function parseWeeklyChange(value: string): string {
	const change = oneLine(value);
	if (change.length > 90) throw new FormError('Use at most 90 characters.');
	return change;
}

export const oneLine = (value: string) => value.trim().replace(/\s+/g, ' ');
