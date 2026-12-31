import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hash } from './session.ts';
import { transaction } from './transaction.ts';
import { findLogin, insertUser } from './user.ts';

/** How long someone has to use one. */
export const invitationDays = 7;

export interface Invitation {
	id: number;
	expiresAt: number;
}

/** Returns the secret part of the link. Only its hash is stored, so it can't be shown again. */
export function createInvitation(db: DatabaseSync, userId: number, now: Date): string {
	const token = randomBytes(32).toString('base64url');
	db.prepare('DELETE FROM invitation WHERE expires_at <= ?').run(now.getTime());
	db.prepare('INSERT INTO invitation (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(
		userId,
		hash(token),
		now.getTime() + invitationDays * 24 * 60 * 60 * 1000
	);
	return token;
}

/** The ones that can still be used. */
export function listInvitations(db: DatabaseSync, userId: number, now: Date): Invitation[] {
	return db
		.prepare(
			`SELECT id, expires_at AS expiresAt FROM invitation
			WHERE user_id = ? AND expires_at > ? ORDER BY id`
		)
		.all(userId, now.getTime()) as unknown as Invitation[];
}

/** Returns false if the person has no such invitation. */
export function cancelInvitation(db: DatabaseSync, userId: number, id: number): boolean {
	return (
		db.prepare('DELETE FROM invitation WHERE id = ? AND user_id = ?').run(id, userId).changes === 1
	);
}

export const isInvitation = (db: DatabaseSync, token: string, now: Date): boolean =>
	db
		.prepare('SELECT 1 FROM invitation WHERE token_hash = ? AND expires_at > ?')
		.get(hash(token), now.getTime()) !== undefined;

/** Adds the person and uses the invitation up. If that fails, it can be tried again. */
export function acceptInvitation(
	db: DatabaseSync,
	token: string,
	now: Date,
	...person: [username: string, passwordHash: string, timeZone: string]
): { userId: number } | { problem: 'invitation' | 'username' } {
	return transaction(db, () => {
		if (!isInvitation(db, token, now)) return { problem: 'invitation' };
		if (findLogin(db, person[0])) return { problem: 'username' };
		db.prepare('DELETE FROM invitation WHERE token_hash = ?').run(hash(token));
		return { userId: insertUser(db, ...person) };
	});
}
