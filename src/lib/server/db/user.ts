import type { DatabaseSync } from 'node:sqlite';
import { transaction } from './transaction.ts';

export interface User {
	id: number;
	username: string;
	timeZone: string;
}

/** The tags everyone starts with. They can change their own. */
const firstTags = ['Slept well', 'Outside', 'Family', 'Work', 'Tired', 'Stressful'];

export function addUser(
	db: DatabaseSync,
	username: string,
	passwordHash: string,
	timeZone: string
): void {
	transaction(db, () => {
		const { lastInsertRowid } = db
			.prepare('INSERT INTO user (username, password_hash, time_zone) VALUES (?, ?, ?)')
			.run(username, passwordHash, timeZone);
		const add = db.prepare('INSERT INTO tag (user_id, position, name) VALUES (?, ?, ?)');
		firstTags.forEach((name, position) => add.run(lastInsertRowid, position, name));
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

/** Also logs the person out everywhere, in case someone else knew the old password. */
export function setPassword(db: DatabaseSync, userId: number, passwordHash: string): void {
	transaction(db, () => {
		db.prepare('UPDATE user SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
		db.prepare('DELETE FROM session WHERE user_id = ?').run(userId);
	});
}
