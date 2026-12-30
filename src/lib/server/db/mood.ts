import type { DatabaseSync } from 'node:sqlite';
import type { Label, LabelChoice, LabelKind, Mood } from '#lib/mood.ts';
import { transaction } from './transaction.ts';

/** The person's moods from `first` to `last`, by day. Days without one aren't in it. */
export function listMoods(
	db: DatabaseSync,
	userId: number,
	first: string,
	last: string
): Map<string, Mood> {
	const rows = db
		.prepare(
			`SELECT day, value, note FROM mood WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY day`
		)
		.all(userId, first, last) as { day: string; value: number; note: string }[];
	const moods = new Map<string, Mood>(
		rows.map(({ day, value, note }) => [day, { value, note, feelings: [], tags: [] }])
	);
	const labels = db
		.prepare(
			`SELECT day, kind, name FROM mood_label JOIN label ON label.id = label_id
			WHERE mood_label.user_id = ? AND day BETWEEN ? AND ? ORDER BY position, name`
		)
		.all(userId, first, last) as { day: string; kind: LabelKind; name: string }[];
	for (const { day, kind, name } of labels) {
		const mood = moods.get(day)!;
		(kind === 'feeling' ? mood.feelings : mood.tags).push(name);
	}
	return moods;
}

/** The first day the person has a mood for. */
export function firstMoodDay(db: DatabaseSync, userId: number): string | undefined {
	return db.prepare('SELECT day FROM mood WHERE user_id = ? ORDER BY day LIMIT 1').get(userId)
		?.day as string | undefined;
}

/** Saves the day's only mood, in place of an earlier one. */
export function setMood(db: DatabaseSync, userId: number, day: string, mood: Mood): void {
	transaction(db, () => {
		removeMood(db, userId, day);
		db.prepare('INSERT INTO mood (user_id, day, value, note) VALUES (?, ?, ?, ?)').run(
			userId,
			day,
			mood.value,
			mood.note
		);
		const add = db.prepare(
			`INSERT INTO mood_label (user_id, day, label_id)
			SELECT user_id, ?, id FROM label WHERE user_id = ? AND kind = ? AND name = ?`
		);
		for (const name of new Set(mood.feelings)) add.run(day, userId, 'feeling', name);
		for (const name of new Set(mood.tags)) add.run(day, userId, 'tag', name);
	});
}

/** Leaves the day without a mood. Its feelings and tags go too. */
export function removeMood(db: DatabaseSync, userId: number, day: string): void {
	db.prepare('DELETE FROM mood WHERE user_id = ? AND day = ?').run(userId, day);
}

/** What the person can choose from, in their order. */
export function listLabels(db: DatabaseSync, userId: number, kind: LabelKind): Label[] {
	return db
		.prepare(
			`SELECT id, name FROM label WHERE user_id = ? AND kind = ? AND hidden = 0 ORDER BY position`
		)
		.all(userId, kind)
		.map((row) => ({ id: row.id as number, name: row.name as string }));
}

/** What the person can choose for `day`: their list, and what the day already has. */
export function listChoices(
	db: DatabaseSync,
	userId: number,
	kind: LabelKind,
	day: string
): (LabelChoice & { chosen: boolean })[] {
	return db
		.prepare(
			`SELECT id, name, hidden, day IS NOT NULL AS chosen
			FROM label LEFT JOIN mood_label ON label_id = id AND mood_label.user_id = label.user_id AND day = ?
			WHERE label.user_id = ? AND kind = ? AND (hidden = 0 OR day IS NOT NULL) ORDER BY hidden, position`
		)
		.all(day, userId, kind)
		.map((row) => ({
			id: row.id as number,
			name: row.name as string,
			listed: !row.hidden,
			chosen: !!row.chosen
		}));
}

export interface LabelChanges {
	/** By id. A new name also shows on past days. '' takes it off the list, and past days keep it. */
	names: Map<number, string>;
	/** A name that was taken off the list comes back with its past days. */
	added: string[];
}

/** Saves nothing, and returns the name, if a label that isn't in `names` already has one of the new names. */
export function changeLabels(
	db: DatabaseSync,
	userId: number,
	kind: LabelKind,
	{ names, added }: LabelChanges
): string | undefined {
	return transaction(db, () => {
		const renamed = [...names].filter(([, name]) => name);
		const other = db.prepare('SELECT id FROM label WHERE user_id = ? AND kind = ? AND name = ?');
		for (const [, name] of renamed) {
			const id = other.get(userId, kind, name)?.id as number | undefined;
			if (id !== undefined && !names.get(id)) return name;
		}

		const hide = db.prepare('UPDATE label SET hidden = 1 WHERE id = ? AND user_id = ?');
		const rename = db.prepare('UPDATE label SET name = ? WHERE id = ? AND user_id = ?');
		for (const [id, name] of names) if (!name) hide.run(id, userId);
		// First to names nobody can type, so two labels can swap theirs.
		for (const [id] of renamed) rename.run(`\n${id}`, id, userId);
		for (const [id, name] of renamed) rename.run(name, id, userId);

		const add = db.prepare(
			`INSERT INTO label (user_id, kind, name, position)
			SELECT ?1, ?2, ?3, coalesce(max(position), 0) + 1 FROM label WHERE user_id = ?1 AND kind = ?2
			ON CONFLICT (user_id, kind, name) DO UPDATE SET hidden = 0, name = excluded.name, position = excluded.position`
		);
		// SQLite only ignores upper and lower case in A to Z.
		const all = db.prepare('SELECT id, name, hidden FROM label WHERE user_id = ? AND kind = ?');
		for (const name of added) {
			const old = all
				.all(userId, kind)
				.find((label) => (label.name as string).toLowerCase() === name.toLowerCase());
			// One that's still on the list keeps its name and place.
			if (old && !old.hidden) continue;
			if (old) rename.run(name, old.id, userId);
			add.run(userId, kind, name);
		}
	});
}
