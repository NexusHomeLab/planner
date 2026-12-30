import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { migrations } from './migrations.ts';
import { openDatabase } from './open.ts';

let folder: string;
let file: string;

beforeEach(() => {
	folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	file = path.join(folder, 'new', 'planner.db');
});
afterEach(() => rmSync(folder, { recursive: true }));

const schema = `SELECT name, sql FROM sqlite_schema ORDER BY name`;
const addUser = `INSERT INTO user (username, password_hash, time_zone) VALUES ('robin', 'x', 'UTC')`;

test('a fresh start creates every table', () => {
	const db = openDatabase(file);
	const tables = db
		.prepare(
			`SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`
		)
		.all()
		.map((row) => row.name);
	db.close();
	expect(tables).toEqual([
		'activity',
		'api_key',
		'entry',
		'label',
		'mood',
		'mood_label',
		'session',
		'todo',
		'tracker',
		'tracker_step',
		'tracker_target',
		'user',
		'weekly_change'
	]);
});

test('a second start changes nothing', () => {
	const first = openDatabase(file);
	first.exec(addUser);
	const before = first.prepare(schema).all();
	first.close();
	const bytes = readFileSync(file);

	const second = openDatabase(file);
	expect(second.prepare(schema).all()).toEqual(before);
	second.close();
	expect(readFileSync(file).equals(bytes)).toBe(true);
});

test('a failed migration leaves the old data untouched', () => {
	const old = openDatabase(file);
	old.exec(addUser);
	const before = old.prepare(schema).all();
	old.close();

	const steps = [
		...migrations,
		`CREATE TABLE extra (id INTEGER); DELETE FROM user;`,
		`INSERT INTO missing_table VALUES (1);`
	];
	expect(() => openDatabase(file, steps)).toThrow('missing_table');

	const db = openDatabase(file);
	expect(db.prepare(schema).all()).toEqual(before);
	expect(db.prepare('SELECT username FROM user').all()).toEqual([{ username: 'robin' }]);
	db.close();
});

test('an older version refuses data from a newer one and leaves the file as it was', () => {
	const newer = openDatabase(file, [...migrations, 'CREATE TABLE extra (id INTEGER)']);
	newer.close();
	const bytes = readFileSync(file);

	expect(() => openDatabase(file)).toThrow('Use a newer version of the app');
	expect(readFileSync(file).equals(bytes)).toBe(true);
});

test.each(['2026-02-30', '2026-2-3', '2026-01-01T10:00:00Z', 'now', ''])(
	'%j is not accepted as a day',
	(day) => {
		const db = openDatabase(file);
		db.exec(addUser);
		const insert = db.prepare('INSERT INTO mood (user_id, day, value) VALUES (1, ?, 3)');
		expect(() => insert.run(day)).toThrow();
		insert.run('2028-02-29');
		db.close();
	}
);

test('entries are kept when their table is copied', () => {
	const old = openDatabase(file, migrations.slice(0, 10));
	old.exec(`${addUser};
		INSERT INTO tracker (user_id, name, unit, rule, start_day) VALUES (1, 'Bike', '$', 'reach', '2026-07-06');
		INSERT INTO entry VALUES (1, '2026-07-06', 0), (1, '2026-07-07', 12.34)`);
	const before = old.prepare('SELECT * FROM entry').all();
	old.close();

	const db = openDatabase(file);
	expect(db.prepare('SELECT * FROM entry').all()).toEqual(before);
	db.exec('DELETE FROM tracker');
	expect(db.prepare('SELECT * FROM entry').all()).toEqual([]);
	db.close();
});
