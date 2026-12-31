import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { addActivity } from './activity.ts';
import { createKey } from './api-key.ts';
import { changeEntry, changeStep } from './entry.ts';
import {
	countAll,
	deleteAll,
	exportAll,
	exportSheet,
	notExported,
	sheets,
	type Sheet
} from './export.ts';
import { rebuildGoal } from './goal.ts';
import { once } from './done-request.ts';
import { createInvitation } from './invitation.ts';
import { addLogEntry, addLogTodo } from './log.ts';
import { setMood } from './mood.ts';
import { openDatabase } from './open.ts';
import { startSession } from './session.ts';
import { createSuggestion } from './suggestion.ts';
import { createTracker, listTrackers } from './tracker.ts';
import { addUser } from './user.ts';
import { setWeeklyChange } from './weekly-change.ts';

const robin = 1;
const sam = 2;
const today = '2026-07-08';
const now = new Date(`${today}T09:30:00Z`);
let db: DatabaseSync;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'secret hash', 'UTC');
	addUser(db, 'sam', 'secret hash', 'UTC');
	// Both have the same things, in turns, so that their ids are mixed.
	const add = (user: number, word: string) => {
		const common = { unit: '', dueDay: null, area: '', missingIsZero: false };
		const walk = createTracker(
			db,
			user,
			{ ...common, name: `${word}walk`, unit: 'km', rule: 'at_least', period: 'day', amount: 3 },
			today
		);
		changeEntry(db, user, walk, today, () => 4.5);
		const trip = createTracker(
			db,
			user,
			{
				...common,
				name: `${word}trip`,
				rule: 'reach',
				period: null,
				dueDay: '2026-06-20',
				steps: ['Pack']
			},
			'2026-06-01'
		);
		rebuildGoal(db, user, trip, '2026-08-01', today);
		const [step] = listTrackers(db, user).find(({ id }) => id === trip)!.steps;
		changeStep(db, user, step.id, null, today);
		const mood = { value: 7, feelings: ['Happy', 'Calm'], tags: ['Outside'], note: `${word}note` };
		setMood(db, user, today, mood);
		setWeeklyChange(db, user, '2026-07-06', `${word}change`);
		addLogEntry(db, user, today, { kind: 'note', text: `${word}entry` }, now);
		addLogTodo(db, user, today, `${word}to-do`, today, now);
		const idea = { name: `${word}idea`, reason: 'Why', slot: null, todoId: null };
		createSuggestion(db, user, today, idea);
		const access = { habits: 'read', budgets: 'none', mood: 'none', notes: 'none' } as const;
		createKey(db, user, `${word}key`, access);
		addActivity(db, user, { keyName: `${word}key`, action: 'read_day', outcome: 'read' }, now);
		startSession(db, user, now);
		createInvitation(db, user, now);
		once(db, user, 'a', [], () => `${word}answer`);
	};
	add(robin, '=');
	add(sam, 'Hidden ');
	return () => db.close();
});

test('it has every row and column of the person, and nothing of anyone else', () => {
	const all = exportAll(db, robin);
	const names = db
		.prepare(`SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`)
		.all()
		.map(({ name }) => name as string);
	// A new table is missing here until someone decides where it goes.
	expect([...Object.keys(all), ...notExported].sort()).toEqual(names.sort());

	const theirs = exportAll(db, sam);
	for (const [table, rows] of Object.entries(all)) {
		expect(rows.length, table).toBeGreaterThan(0);
		// Between them they have everything that's in the database.
		const stored = db.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];
		const secret = { user: 'password_hash', api_key: 'key_hash', invitation: 'token_hash' }[table];
		const expected = stored.map((row) =>
			Object.fromEntries(Object.entries(row).filter(([column]) => column !== secret))
		);
		const both = [...rows, ...theirs[table]];
		expect(both, table).toHaveLength(expected.length);
		expect(both, table).toEqual(expect.arrayContaining(expected));
	}
	expect(JSON.stringify(all)).not.toMatch(/Hidden|sam|hash/);
});

test('deleting everything leaves the account, the first labels and everyone else', () => {
	const [mine, theirs] = [exportAll(db, robin), exportAll(db, sam)];
	expect(countAll(db, robin)).toEqual({
		...{ trackers: 2, amounts: 1, moods: 1, todos: 1, logEntries: 2, keys: 1, invitations: 1 }
	});
	db.prepare("UPDATE label SET name = 'Mine' WHERE user_id = ? AND name = 'Work'").run(robin);
	deleteAll(db, robin);
	const { user, label, ...rest } = exportAll(db, robin);
	expect(user).toEqual(mine.user);
	const names = (rows: Record<string, unknown>[]) => rows.map(({ name }) => name);
	expect(names(label)).toEqual(names(mine.label));
	for (const [table, rows] of Object.entries(rest)) expect(rows, table).toEqual([]);
	expect(exportAll(db, sam)).toEqual(theirs);
	expect(db.prepare('SELECT count(*) AS n FROM session').get()).toEqual({ n: 2 });
	expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
});

test('each sheet has the person’s rows, with names in place of ids', () => {
	const rows = (sheet: Sheet) => exportSheet(db, robin, sheet).rows;
	expect(rows('trackers')).toMatchObject([
		{ name: '=walk', kind: 'habit', target: 3, unit: 'km' },
		{ name: '=trip', kind: 'goal', target: null }
	]);
	expect(rows('amounts')).toMatchObject([{ day: today, tracker: '=walk', amount: 4.5 }]);
	expect(rows('steps')).toMatchObject([{ goal: '=trip', step: 'Pack', finished_day: today }]);
	expect(rows('moods')).toEqual([
		{ day: today, mood: 7, feelings: 'Happy, Calm', tags: 'Outside', note: '=note' }
	]);
	expect(rows('todos')).toMatchObject([{ name: '=to-do', backlog: 'no' }]);
	expect(rows('log')).toEqual([
		{ day: today, kind: 'note', text: '=entry' },
		{ day: today, kind: 'todo', text: '=to-do' }
	]);
	for (const sheet of Object.keys(sheets) as Sheet[]) {
		expect(JSON.stringify(rows(sheet)), sheet).not.toContain('Hidden');
	}
});

test('a sheet without rows still has its columns', () => {
	addUser(db, 'new', 'x', 'UTC');
	expect(exportSheet(db, 3, 'amounts')).toEqual({
		columns: ['day', 'tracker', 'amount', 'unit', 'sent_by'],
		rows: []
	});
});
