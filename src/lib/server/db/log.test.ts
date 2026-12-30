import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import {
	addLogEntry,
	addLogTodo,
	daysWithLog,
	deleteLogEntry,
	getLogEntry,
	listLog,
	updateLogEntry
} from './log.ts';
import { setMood } from './mood.ts';
import { openDatabase } from './open.ts';
import { deleteTodo, finishTodo, listTodos, moveTodo, updateTodo } from './todo.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
const [monday, tuesday, today] = ['2026-07-06', '2026-07-07', '2026-07-08'];
const now = new Date('2026-07-08T09:30:00Z');
let db: DatabaseSync;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	return () => db.close();
});

const note = (text: string, day = today, user = robin) =>
	addLogEntry(db, user, day, { kind: 'note', text }, now);
const all = (user = robin) => listLog(db, user, '0000-01-01', '9999-12-31');

test('an entry can be added, changed and deleted', () => {
	note('Coffee');
	const [{ id }] = all();
	expect(all()).toEqual([
		{ id, day: today, kind: 'note', text: 'Coffee', time: now.getTime(), todo: null }
	]);
	expect(updateLogEntry(db, robin, id, { kind: 'event', text: 'Tea' })).toBe(true);
	expect(getLogEntry(db, robin, id)).toMatchObject({ kind: 'event', text: 'Tea' });
	expect(deleteLogEntry(db, robin, id)).toBe(true);
	expect(all()).toEqual([]);
});

test('a to-do is the same one as in the list', () => {
	addLogTodo(db, robin, monday, 'Call', today, now);
	const [todo, ...others] = listTodos(db, robin, today);
	expect(others).toEqual([]);
	expect(todo).toMatchObject({ name: 'Call', addedDay: today, inBacklog: false });

	updateTodo(db, robin, todo.id, { ...todo, name: 'Call Sam' });
	moveTodo(db, robin, todo.id, true);
	expect(all()).toMatchObject([
		{ day: monday, kind: 'todo', text: 'Call Sam', todo: { id: todo.id, inBacklog: true } }
	]);
	finishTodo(db, robin, todo.id, today);
	expect(all()).toMatchObject([{ todo: { finishedDay: today } }]);

	// It can't be changed or deleted as if it were a note.
	const [{ id }] = all();
	expect(updateLogEntry(db, robin, id, { kind: 'note', text: 'Lost' })).toBe(false);
	expect(deleteLogEntry(db, robin, id)).toBe(false);
	deleteTodo(db, robin, todo.id);
	expect(all()).toEqual([]);
});

test('earlier days are those with an entry or a line from Mood, newest first', () => {
	const mood = { value: 5, note: '', feelings: [], tags: [] };
	note('One', '2026-06-01');
	note('Two', monday);
	note('Three', monday);
	note('Hidden', '2026-07-05', sam);
	setMood(db, robin, '2026-06-30', mood);
	setMood(db, robin, tuesday, { ...mood, note: 'Quiet' });
	expect(daysWithLog(db, robin, today, 10)).toEqual([tuesday, monday, '2026-06-01']);
	expect(daysWithLog(db, robin, tuesday, 1)).toEqual([monday]);
});

test('another person’s entries can’t be read, changed or deleted', () => {
	note('Hidden', today, sam);
	const [{ id }] = all(sam);
	expect(all()).toEqual([]);
	expect(getLogEntry(db, robin, id)).toBeUndefined();
	expect(updateLogEntry(db, robin, id, { kind: 'note', text: 'Changed' })).toBe(false);
	expect(deleteLogEntry(db, robin, id)).toBe(false);
	expect(all(sam)).toMatchObject([{ text: 'Hidden' }]);
});
