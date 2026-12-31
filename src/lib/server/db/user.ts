import type { DatabaseSync } from 'node:sqlite';
import type { ScoreSet } from '#lib/scores.ts';
import { transaction } from './transaction.ts';

export interface User {
	id: number;
	username: string;
	timeZone: string;
}

/** What everyone can choose from at first. They can change their own. */
const firstLabels = {
	feeling: [
		...['Happy', 'Excited', 'Grateful', 'Calm', 'Content', 'Unmotivated'],
		...['Lonely', 'Anxious', 'Irritable', 'Sad', 'Overwhelmed', 'Hopeless']
	],
	tag: ['Slept well', 'Outside', 'Family', 'Work', 'Tired', 'Stressful']
};

export function addUser(
	db: DatabaseSync,
	username: string,
	passwordHash: string,
	timeZone: string
): void {
	transaction(db, () => insertUser(db, username, passwordHash, timeZone));
}

/** Returns their id. Goes in a transaction. */
export function insertUser(
	db: DatabaseSync,
	username: string,
	passwordHash: string,
	timeZone: string
): number {
	const { lastInsertRowid } = db
		.prepare('INSERT INTO user (username, password_hash, time_zone) VALUES (?, ?, ?)')
		.run(username, passwordHash, timeZone);
	const userId = Number(lastInsertRowid);
	addFirstLabels(db, userId);
	return userId;
}

export function addFirstLabels(db: DatabaseSync, userId: number): void {
	const add = db.prepare('INSERT INTO label (user_id, kind, name, position) VALUES (?, ?, ?, ?)');
	for (const [kind, names] of Object.entries(firstLabels)) {
		names.forEach((name, position) => add.run(userId, kind, name, position));
	}
}

export const hasUsers = (db: DatabaseSync): boolean =>
	db.prepare('SELECT 1 FROM user LIMIT 1').get() !== undefined;

export const listUsernames = (db: DatabaseSync): string[] =>
	(db.prepare('SELECT username FROM user ORDER BY id').all() as { username: string }[]).map(
		({ username }) => username
	);

/** Returns false if anyone has an account already, such as when two people send the form at once. */
export function addFirstUser(db: DatabaseSync, ...person: [string, string, string]): boolean {
	return transaction(db, () => {
		if (hasUsers(db)) return false;
		insertUser(db, ...person);
		return true;
	});
}

/** What login needs to know. Upper and lower case don't matter in usernames. */
export function findLogin(
	db: DatabaseSync,
	username: string
): { id: number; passwordHash: string } | undefined {
	return db
		.prepare('SELECT id, password_hash AS passwordHash FROM user WHERE username = ?')
		.get(username) as { id: number; passwordHash: string } | undefined;
}

/**
 * Changes what counts as today. Days that were logged keep their date. A tracker that would only start after `today`, the
 * day it is in the new time zone, starts then instead. Otherwise it would be missing until its day comes.
 */
export function setTimeZone(
	db: DatabaseSync,
	userId: number,
	timeZone: string,
	today: string
): void {
	transaction(db, () => {
		db.prepare('UPDATE user SET time_zone = ? WHERE id = ?').run(timeZone, userId);
		db.prepare(
			`UPDATE tracker_target SET from_day = ? FROM tracker
			WHERE tracker.id = tracker_id AND from_day = start_day AND user_id = ? AND start_day > ?`
		).run(today, userId, today);
		db.prepare('UPDATE tracker SET start_day = ? WHERE user_id = ? AND start_day > ?').run(
			today,
			userId,
			today
		);
	});
}

/** The colours someone chose for the scores. They're for past days too, because only the score itself is stored. */
export function getScoreSet(db: DatabaseSync, userId: number): ScoreSet {
	const { score } = db.prepare('SELECT score_set AS score FROM user WHERE id = ?').get(userId) as {
		score: ScoreSet;
	};
	return score;
}

export function setScoreSet(db: DatabaseSync, userId: number, set: ScoreSet): void {
	db.prepare('UPDATE user SET score_set = ? WHERE id = ?').run(set, userId);
}

/** Also logs the person out everywhere, in case someone else knew the old password. */
export function setPassword(db: DatabaseSync, userId: number, passwordHash: string): void {
	transaction(db, () => {
		db.prepare('UPDATE user SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
		db.prepare('DELETE FROM session WHERE user_id = ?').run(userId);
	});
}
