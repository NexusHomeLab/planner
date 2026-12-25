import type { DatabaseSync } from 'node:sqlite';
import type { Mood } from '#lib/mood.ts';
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
		rows.map(({ day, value, note }) => [day, { value, note, tags: [] }])
	);
	const tags = db
		.prepare('SELECT day, tag FROM mood_tag WHERE user_id = ? AND day BETWEEN ? AND ? ORDER BY tag')
		.all(userId, first, last) as { day: string; tag: string }[];
	for (const { day, tag } of tags) moods.get(day)!.tags.push(tag);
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
		const add = db.prepare('INSERT INTO mood_tag (user_id, day, tag) VALUES (?, ?, ?)');
		for (const tag of new Set(mood.tags)) add.run(userId, day, tag);
	});
}

/** Leaves the day without a mood. Its tags go too. */
export function removeMood(db: DatabaseSync, userId: number, day: string): void {
	db.prepare('DELETE FROM mood WHERE user_id = ? AND day = ?').run(userId, day);
}

/** The tags the person can choose from, in their order. */
export function listTags(db: DatabaseSync, userId: number): string[] {
	return db
		.prepare('SELECT name FROM tag WHERE user_id = ? ORDER BY position')
		.all(userId)
		.map((row) => row.name as string);
}

/** Replaces the tags to choose from. Days that already have a tag keep it. */
export function setTags(db: DatabaseSync, userId: number, names: string[]): void {
	transaction(db, () => {
		db.prepare('DELETE FROM tag WHERE user_id = ?').run(userId);
		const add = db.prepare('INSERT INTO tag (user_id, position, name) VALUES (?, ?, ?)');
		names.forEach((name, position) => add.run(userId, position, name));
	});
}
