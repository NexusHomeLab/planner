import type { DatabaseSync } from 'node:sqlite';

export interface User {
	id: number;
	username: string;
	timeZone: string;
}

export function addUser(
	db: DatabaseSync,
	username: string,
	passwordHash: string,
	timeZone: string
): void {
	db.prepare('INSERT INTO user (username, password_hash, time_zone) VALUES (?, ?, ?)').run(
		username,
		passwordHash,
		timeZone
	);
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
	db.exec('BEGIN IMMEDIATE');
	try {
		db.prepare('UPDATE user SET password_hash = ? WHERE id = ?').run(passwordHash, userId);
		db.prepare('DELETE FROM session WHERE user_id = ?').run(userId);
		db.exec('COMMIT');
	} catch (error) {
		if (db.isTransaction) db.exec('ROLLBACK');
		throw error;
	}
}
