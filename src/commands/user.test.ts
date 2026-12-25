import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openDatabase } from '#lib/server/db/open.ts';
import { findLogin } from '#lib/server/db/user.ts';
import { passwordMatches } from '#lib/server/password.ts';

let folder: string;
let db: DatabaseSync;

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	db = openDatabase(path.join(folder, 'planner.db'));
});
afterEach(() => {
	db.close();
	rmSync(folder, { recursive: true });
});

const run = (password: string, ...args: string[]) =>
	spawnSync(process.execPath, ['src/commands/user.ts', ...args], {
		env: { ...process.env, DATABASE_PATH: path.join(folder, 'planner.db') },
		input: `${password}\n`,
		encoding: 'utf8'
	});

test('adds a person, whose name is taken in upper and lower case', async () => {
	expect(run('first password', 'add', 'Robin', 'Europe/Paris').status).toBe(0);
	expect(db.prepare('SELECT username, time_zone FROM user').all()).toEqual([
		{ username: 'Robin', time_zone: 'Europe/Paris' }
	]);
	expect(await passwordMatches('first password', findLogin(db, 'robin')?.passwordHash)).toBe(true);
	expect(run('other password', 'add', 'robin', 'UTC').stderr).toContain('already exists');
});

test('a new password replaces the old one and ends only that person’s sessions', async () => {
	run('first password', 'add', 'robin', 'UTC');
	run('first password', 'add', 'sam', 'UTC');
	db.exec(`INSERT INTO session (token_hash, user_id, expires_at) VALUES ('a', 1, 0), ('b', 2, 0)`);

	expect(run('second password', 'password', 'robin').status).toBe(0);
	const stored = findLogin(db, 'robin')?.passwordHash;
	expect(await passwordMatches('second password', stored)).toBe(true);
	expect(await passwordMatches('first password', stored)).toBe(false);
	expect(db.prepare('SELECT token_hash FROM session').all()).toEqual([{ token_hash: 'b' }]);
});

test.each([
	['too short', 'add', 'robin', 'UTC'],
	['long enough password', 'add', 'robin', 'Mars/Olympus'],
	['long enough password', 'add', 'two words', 'UTC'],
	['long enough password', 'add', 'robin'],
	['long enough password', 'password', 'nobody'],
	['long enough password', 'remove', 'robin']
])('refuses %j with %s %s %s', (password, ...args) => {
	const result = run(password, ...args);
	expect(result.status).toBe(1);
	expect(result.stderr).not.toBe('');
	expect(db.prepare('SELECT * FROM user').all()).toEqual([]);
});
