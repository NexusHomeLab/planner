import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Access } from '#lib/access.ts';
import { localDay } from '#lib/day.ts';
import { hash } from './session.ts';
import type { User } from './user.ts';

export interface ApiKey {
	id: number;
	name: string;
	access: Access;
	lastUsedDay: string | null;
}

/** What a request with a key may do, and with whose data. */
export interface KeyUse {
	user: User;
	/** What the person called the key. */
	name: string;
	access: Access;
}

/** Returns the key itself. Only its hash is stored, so it can't be shown again. */
export function createKey(db: DatabaseSync, userId: number, name: string, access: Access): string {
	const key = `pillar_${randomBytes(32).toString('base64url')}`;
	db.prepare(
		`INSERT INTO api_key (user_id, name, key_hash, habits, budgets, mood, notes, todos, suggestions)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
	).run(
		userId,
		name,
		hash(key),
		access.habits,
		access.budgets,
		access.mood,
		access.notes,
		access.todos ?? 'none',
		access.suggestions ?? 'none'
	);
	return key;
}

export function listKeys(db: DatabaseSync, userId: number): ApiKey[] {
	const rows = db
		.prepare(
			`SELECT id, name, habits, budgets, mood, notes, todos, suggestions,
				last_used_day AS lastUsedDay
			FROM api_key WHERE user_id = ? ORDER BY id`
		)
		.all(userId) as unknown as (Omit<ApiKey, 'access'> & Access)[];
	return rows.map(({ id, name, lastUsedDay, ...access }) => ({ id, name, lastUsedDay, access }));
}

/** Returns false if the person has no such key. */
export function revokeKey(db: DatabaseSync, userId: number, id: number): boolean {
	return (
		db.prepare('DELETE FROM api_key WHERE id = ? AND user_id = ?').run(id, userId).changes === 1
	);
}

/** Finds out whose key it is, and remembers that it was used today. */
export function useKey(db: DatabaseSync, key: string, now: Date): KeyUse | undefined {
	const row = db
		.prepare(
			`SELECT api_key.id AS keyId, last_used_day AS lastUsedDay, habits, budgets, mood, notes, todos,
				suggestions, name, user.id, username, time_zone AS timeZone
			FROM api_key JOIN user ON user.id = user_id WHERE key_hash = ?`
		)
		.get(hash(key)) as
		({ keyId: number; lastUsedDay: string | null; name: string } & User & Access) | undefined;
	if (!row) return undefined;
	const { keyId, lastUsedDay, name, id, username, timeZone, ...access } = row;
	const today = localDay(now, timeZone);
	// Once a day, so that reading doesn't mean writing every time.
	if (lastUsedDay !== today) {
		db.prepare('UPDATE api_key SET last_used_day = ? WHERE id = ?').run(today, keyId);
	}
	return { user: { id, username, timeZone }, name, access };
}
