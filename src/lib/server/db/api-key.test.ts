import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, onTestFinished, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { createKey, listKeys, revokeKey, useKey } from './api-key.ts';
import { migrations } from './migrations.ts';
import { openDatabase } from './open.ts';
import { hash } from './session.ts';
import { addUser, findLogin } from './user.ts';

let db: DatabaseSync;
let robin: number;
let sam: number;
const access: Access = {
	habits: 'log',
	budgets: 'read',
	mood: 'none',
	notes: 'none',
	todos: 'change',
	suggestions: 'log'
};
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

/** A key as versions before to-dos stored it. */
function addOldKey(db: DatabaseSync, { habits, budgets, mood, notes }: Access): string {
	db.prepare(
		`INSERT INTO api_key (user_id, name, key_hash, habits, budgets, mood, notes)
		VALUES (1, 'Phone', ?, ?, ?, ?, ?)`
	).run(hash('old key'), habits, budgets, mood, notes);
	return 'old key';
}

test('keys from before the level for changes keep their access and still work', () => {
	const folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	onTestFinished(() => rmSync(folder, { recursive: true }));
	const file = path.join(folder, 'planner.db');
	const levels = ['none', 'read', 'log'] as const;
	const keys = levels.flatMap((habits) =>
		levels.flatMap((budgets) =>
			levels.flatMap((mood) => levels.map((notes) => ({ habits, budgets, mood, notes })))
		)
	);
	{
		using old = openDatabase(file, migrations.slice(0, 7));
		addUser(old, 'robin', 'x', 'UTC');
		addUser(old, 'sam', 'x', 'UTC');
		const add = old.prepare('INSERT INTO api_key VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
		// Ids with gaps, as after revoking some.
		for (const [i, { habits, budgets, mood, notes }] of keys.entries()) {
			const used = i % 2 ? '2026-07-05' : null;
			const user = (i % 2) + 1;
			add.run(i * 3 + 5, user, `Key ${i}`, hash(`secret ${i}`), habits, budgets, mood, notes, used);
		}
	}
	using updated = openDatabase(file);
	const listed = [...listKeys(updated, 1), ...listKeys(updated, 2)].sort((a, b) => a.id - b.id);
	expect(listed).toEqual(
		keys.map((access, i) => ({
			...{
				id: i * 3 + 5,
				name: `Key ${i}`,
				access: { ...access, todos: 'none', suggestions: 'none' }
			},
			lastUsedDay: i % 2 ? '2026-07-05' : null
		}))
	);
	for (const [i, access] of keys.entries()) {
		const username = i % 2 ? 'sam' : 'robin';
		expect(useKey(updated, `secret ${i}`, now)).toMatchObject({ user: { username }, access });
	}
	const index = `SELECT tbl_name FROM sqlite_schema WHERE name = 'api_key_user'`;
	expect(updated.prepare(index).get()).toEqual({ tbl_name: 'api_key' });
	expect(createKey(updated, 1, 'New', { ...keys[0], habits: 'change' })).toBeDefined();
	updated.exec('DELETE FROM user WHERE id = 1');
	expect(updated.prepare('SELECT DISTINCT user_id FROM api_key').all()).toEqual([{ user_id: 2 }]);
});

test('keys that can change trackers don’t get to delete them', () => {
	const folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	onTestFinished(() => rmSync(folder, { recursive: true }));
	const file = path.join(folder, 'planner.db');
	const before = { habits: 'change', budgets: 'log', mood: 'read', notes: 'none' } as const;
	let key: string;
	{
		using old = openDatabase(file, migrations.slice(0, 8));
		addUser(old, 'robin', 'x', 'UTC');
		key = addOldKey(old, before);
	}
	using updated = openDatabase(file);
	expect(useKey(updated, key, now)?.access).toEqual({
		...before,
		todos: 'none',
		suggestions: 'none'
	});
	createKey(updated, 1, 'New', { ...before, habits: 'delete', budgets: 'delete' });
});

test('keys from before moods and notes had every level keep their access', () => {
	const folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	onTestFinished(() => rmSync(folder, { recursive: true }));
	const file = path.join(folder, 'planner.db');
	const before = { habits: 'delete', budgets: 'change', mood: 'log', notes: 'read' } as const;
	let key: string;
	{
		using old = openDatabase(file, migrations.slice(0, 9));
		addUser(old, 'robin', 'x', 'UTC');
		key = addOldKey(old, before);
		expect(() => addOldKey(old, { ...before, mood: 'change' })).toThrow('CHECK');
	}
	using updated = openDatabase(file);
	expect(useKey(updated, key, now)?.access).toEqual({
		...before,
		todos: 'none',
		suggestions: 'none'
	});
	const every = { habits: 'delete', budgets: 'delete', mood: 'delete', notes: 'delete' } as const;
	expect(useKey(updated, createKey(updated, 1, 'New', every), now)?.access).toMatchObject(every);
	const unknown = { ...every, notes: 'everything' as 'log' };
	expect(() => createKey(updated, 1, 'Wrong', unknown)).toThrow('CHECK');
});
