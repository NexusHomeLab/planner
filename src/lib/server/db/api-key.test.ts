import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { createKey, listKeys, revokeKey, useKey } from './api-key.ts';
import { openDatabase } from './open.ts';
import { addUser, findLogin } from './user.ts';

let db: DatabaseSync;
let robin: number;
let sam: number;
const access: Access = { habits: 'log', budgets: 'read', mood: 'none', notes: 'none' };
const now = new Date('2026-07-06T23:30:00Z');

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'Europe/Paris');
	addUser(db, 'sam', 'x', 'UTC');
	robin = findLogin(db, 'robin')!.id;
	sam = findLogin(db, 'sam')!.id;
	return () => db.close();
});

test('a key is long, random and not stored', () => {
	const key = createKey(db, robin, 'Phone', access);
	expect(key).toMatch(/^pillar_[\w-]{43}$/);
	expect(createKey(db, robin, 'Phone', access)).not.toBe(key);
	expect(JSON.stringify(db.prepare('SELECT * FROM api_key').all())).not.toContain(key.slice(7));
});

test('a key says whose it is and what it may do', () => {
	const key = createKey(db, robin, 'Phone', access);
	const user = { id: robin, username: 'robin', timeZone: 'Europe/Paris' };
	expect(useKey(db, key, now)).toEqual({ user, name: 'Phone', access });
	expect(useKey(db, `${key}x`, now)).toBeUndefined();
	expect(useKey(db, key.toLowerCase(), now)).toBeUndefined();
});

test('the last use is a day in the person’s own time zone', () => {
	const key = createKey(db, robin, 'Phone', access);
	createKey(db, robin, 'Laptop', access);
	expect(listKeys(db, robin)[0]).toMatchObject({ name: 'Phone', access, lastUsedDay: null });
	useKey(db, key, now);
	expect(listKeys(db, robin).map(({ lastUsedDay }) => lastUsedDay)).toEqual(['2026-07-07', null]);
	useKey(db, key, new Date('2026-07-08T12:00:00Z'));
	expect(listKeys(db, robin)[0].lastUsedDay).toBe('2026-07-08');
});

test('only its owner can see or revoke a key, and then it stops working', () => {
	const key = createKey(db, robin, 'Phone', access);
	const other = createKey(db, robin, 'Laptop', access);
	const [{ id }] = listKeys(db, robin);
	expect(listKeys(db, sam)).toEqual([]);
	expect(revokeKey(db, sam, id)).toBe(false);
	expect(useKey(db, key, now)).toBeDefined();

	expect(revokeKey(db, robin, id)).toBe(true);
	expect(useKey(db, key, now)).toBeUndefined();
	expect(useKey(db, other, now)).toBeDefined();
});
