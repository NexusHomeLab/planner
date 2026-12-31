import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { addDays } from '#lib/day.ts';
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
		'done_request',
		'entry',
		'goal_rebuild',
		'invitation',
		'label',
		'log_entry',
		'mood',
		'mood_label',
		'session',
		'suggestion',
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
	expect(db.prepare('SELECT tracker_id, day, amount FROM entry').all()).toEqual(before);
	db.exec('DELETE FROM tracker');
	expect(db.prepare('SELECT * FROM entry').all()).toEqual([]);
	db.close();
});

test('steps of goals under way get dates from the day of the update on', () => {
	const old = openDatabase(file, migrations.slice(0, 13));
	const today = new Date().toISOString().slice(0, 10);
	const goal = (due: string | null, archived: string | null, finished: string | null = null) => {
		const id = old
			.prepare(
				`INSERT INTO tracker (user_id, name, unit, rule, start_day, due_day, archived_day)
				VALUES (1, 'Goal', '', 'reach', '2026-07-06', ?, ?)`
			)
			.run(due, archived).lastInsertRowid;
		for (const [i, day] of [finished, null, null].entries()) {
			old
				.prepare(
					`INSERT INTO tracker_step (tracker_id, position, name, finished_day) VALUES (?, ?, 'x', ?)`
				)
				.run(id, i + 1, day);
		}
	};
	old.exec(addUser);
	const due = addDays(today, 21);
	goal(due, null);
	goal(due, null, '2026-07-07');
	goal(null, null);
	goal(due, '2026-07-08');
	goal('2026-07-20', null);
	old.close();

	const db = openDatabase(file);
	const days = db
		.prepare('SELECT due_day FROM tracker_step ORDER BY tracker_id, position')
		.all()
		.map((row) => row.due_day);
	db.close();
	expect(days).toEqual([
		...[addDays(today, 8), addDays(today, 14), due],
		...[null, addDays(today, 11), due],
		...Array<null>(9).fill(null)
	]);
});

/** Something in every table of 0.1.0, except for moods and events, which 0.2.0 deletes. */
const first = `${addUser};
	INSERT INTO session VALUES ('token', 1, 1);
	INSERT INTO api_key (user_id, name, key_hash) VALUES (1, 'Phone', 'hash');
	INSERT INTO tracker (user_id, name, unit, rule, period, start_day, archived_day, missing_is_zero) VALUES
		(1, 'Walk', 'km', 'at_least', 'day', '2026-07-06', NULL, 0),
		(1, 'Snacks', '$', 'under', 'week', '2026-07-06', '2026-07-20', 1),
		(1, 'Trip', '', 'reach', NULL, '2026-07-06', NULL, 0);
	INSERT INTO tracker_target VALUES (1, '2026-07-06', 3), (1, '2026-07-13', 4.5), (2, '2026-07-06', 20);
	INSERT INTO tracker_step (tracker_id, position, name, finished_day) VALUES (3, 1, 'Book', '2026-07-08'), (3, 2, 'Pack', NULL);
	INSERT INTO entry VALUES (1, '2026-07-06', 0), (1, '2026-07-07', 3.25), (2, '2026-07-07', 12);
	INSERT INTO weekly_change VALUES (1, '2026-07-06', 'Shoes by the door')`;
const mood = `INSERT INTO label (user_id, kind, name, position) VALUES (1, 'feeling', 'Calm', 0), (1, 'tag', 'Outside', 0);
	INSERT INTO mood VALUES (1, '2026-07-06', 7, 'Rain');
	INSERT INTO mood_label SELECT user_id, '2026-07-06', id FROM label WHERE name IN ('Calm', 'Outside')`;
const activity = `INSERT INTO activity VALUES (1, 1, 1, 'Phone', 'read_day', 'read', '{}')`;

test.each([
	['0.1.0', 2, [first]],
	['0.2.0', 5, [first, mood]],
	['0.7.0', 10, [first, mood, activity]]
])('an update from %s keeps what was logged', (_release, version, sql) => {
	const old = openDatabase(file, migrations.slice(0, version));
	for (const statements of sql) old.exec(statements);
	const everything = (db: DatabaseSync, table: string, columns: string[]) =>
		db.prepare(`SELECT ${columns.join(', ')} FROM ${table} ORDER BY 1, 2, 3`).all();
	const gone = version === 2 ? ['mood', 'mood_tag', 'event', 'tag'] : [];
	const before = old
		.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
		.all()
		.map(({ name }) => name as string)
		.filter((table) => !gone.includes(table))
		.map((table) => {
			const columns = old.prepare(`SELECT * FROM ${table}`).columns();
			const names = columns.map(({ name }) => name);
			return { table, names, rows: everything(old, table, names) };
		});
	old.close();

	const db = openDatabase(file);
	for (const { table, names, rows } of before) {
		expect(rows.length, table).toBeGreaterThan(0);
		expect(everything(db, table, names), table).toEqual(rows);
	}
	expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
	db.close();
});
