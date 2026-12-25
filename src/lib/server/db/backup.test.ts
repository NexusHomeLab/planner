import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { openDatabase } from './open.ts';

let folder: string;
let file: string;
let copy: string;

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	file = path.join(folder, 'planner.db');
	copy = path.join(folder, 'copy.db');
	const db = openDatabase(file);
	db.exec(`INSERT INTO user (username, password_hash, time_zone) VALUES ('robin', 'x', 'UTC')`);
	db.close();
});
afterEach(() => rmSync(folder, { recursive: true }));

const runBackup = (...args: string[]) =>
	spawnSync(process.execPath, ['src/commands/backup.ts', ...args], {
		env: { ...process.env, DATABASE_PATH: file },
		encoding: 'utf8'
	});

// Every transaction adds two changes, so an odd number would mean half of one was copied.
const writer = `
	const { DatabaseSync } = require('node:sqlite');
	const db = new DatabaseSync(process.argv[1], { timeout: 5000 });
	const add = db.prepare("INSERT INTO weekly_change VALUES (1, date('2000-01-03', ? || ' days'), ?)");
	for (let i = 0; ; i++) {
		db.exec('BEGIN IMMEDIATE');
		add.run(2 * i, 'x'.repeat(500));
		add.run(2 * i + 1, 'y'.repeat(500));
		db.exec('COMMIT');
		if (i === 200) console.log('writing');
	}
`;

test('a copy made during writes opens, is intact and has no half-written changes', async () => {
	const child = spawn(process.execPath, ['-e', writer, file]);
	try {
		await once(child.stdout, 'data');
		const result = runBackup(copy);
		expect(result.stderr).toBe('');
		expect(result.status).toBe(0);
		expect(child.exitCode).toBeNull();
	} finally {
		child.kill();
		await once(child, 'exit');
	}

	const count = (db: DatabaseSync) =>
		db.prepare('SELECT count(*) AS n FROM weekly_change').get()!.n as number;
	const original = openDatabase(file);
	const copied = openDatabase(copy);
	expect(copied.prepare('PRAGMA integrity_check').all()).toEqual([{ integrity_check: 'ok' }]);
	expect(copied.prepare('SELECT username FROM user').all()).toEqual([{ username: 'robin' }]);
	expect(count(copied)).toBeGreaterThan(400);
	expect(count(copied) % 2).toBe(0);
	expect(count(original)).toBeGreaterThan(count(copied));
	original.close();
	copied.close();
});

test('an existing file is never overwritten', () => {
	writeFileSync(copy, 'an older copy');
	const result = runBackup(copy);
	expect(result.status).toBe(1);
	expect(result.stderr).toContain('already exists');
	expect(readFileSync(copy, 'utf8')).toBe('an older copy');
});

test('a missing database is an error and leaves nothing behind', () => {
	file = path.join(folder, 'elsewhere.db');
	expect(runBackup(copy).status).toBe(1);
	expect(existsSync(file)).toBe(false);
	expect(readdirSync(folder).some((name) => name.startsWith('copy.db'))).toBe(false);
});
