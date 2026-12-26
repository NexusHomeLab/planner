import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { User } from './user.ts';

/** How long a login lasts. */
export const sessionDays = 90;

/** Only this hash is stored, so a copy of the database can't be used to log in. Also used for access keys. */
export const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Starts a session and returns its secret token, which goes in the person's cookie. */
export function startSession(db: DatabaseSync, userId: number, now: Date): string {
	const token = randomBytes(32).toString('base64url');
	db.prepare('DELETE FROM session WHERE expires_at <= ?').run(now.getTime());
	db.prepare('INSERT INTO session (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
		hash(token),
		userId,
		now.getTime() + sessionDays * 24 * 60 * 60 * 1000
	);
	return token;
}

/** The person whose session this is, if it hasn't ended. */
export function sessionUser(db: DatabaseSync, token: string, now: Date): User | undefined {
	return db
		.prepare(
			`SELECT user.id, user.username, user.time_zone AS timeZone
			FROM session JOIN user ON user.id = session.user_id
			WHERE session.token_hash = ? AND session.expires_at > ?`
		)
		.get(hash(token), now.getTime()) as User | undefined;
}

export function endSession(db: DatabaseSync, token: string): void {
	db.prepare('DELETE FROM session WHERE token_hash = ?').run(hash(token));
}
