import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { changeStep } from './entry.ts';
import { openDatabase } from './open.ts';
import {
	createTodo,
	deleteTodo,
	finishTodo,
	getTodo,
	listPostponed,
	listTodos,
	moveTodo,
	postponeStep,
	reopenTodo,
	updateTodo
} from './todo.ts';
import { createTracker, getTracker } from './tracker.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
const monday = '2026-07-06';
const tuesday = '2026-07-07';
let db: DatabaseSync;
let form: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	form = createTodo(db, robin, { name: 'Send the form', dueDay: null, minutes: null }, monday);
	return () => db.close();
});

const names = (day: string, user = robin) => listTodos(db, user, day).map(({ name }) => name);

test('it stays on the list until it’s finished, and then only on that day', () => {
	expect([names(monday), names(tuesday)]).toEqual([['Send the form'], ['Send the form']]);
	expect(finishTodo(db, robin, form, monday)).toBe(true);
	expect([names(monday), names(tuesday)]).toEqual([['Send the form'], []]);
	// A second time doesn't move it to another day.
	expect(finishTodo(db, robin, form, tuesday)).toBe(false);
	expect(getTodo(db, robin, form)?.finishedDay).toBe(monday);

	expect(reopenTodo(db, robin, form)).toBe(true);
	expect(reopenTodo(db, robin, form)).toBe(false);
	expect(names(tuesday)).toEqual(['Send the form']);
});

test('it can be changed, moved to the backlog and back, and deleted', () => {
	const changed = { name: 'Send the lease', dueDay: tuesday, minutes: 10 };
	expect(updateTodo(db, robin, form, changed)).toBe(true);
	expect(moveTodo(db, robin, form, true)).toBe(true);
	expect(getTodo(db, robin, form)).toEqual({
		...{ id: form, ...changed, addedDay: monday },
		...{ finishedDay: null, inBacklog: true }
	});
	expect(moveTodo(db, robin, form, false)).toBe(true);
	expect(getTodo(db, robin, form)?.inBacklog).toBe(false);

	finishTodo(db, robin, form, monday);
	expect(moveTodo(db, robin, form, true)).toBe(false);
	expect(deleteTodo(db, robin, form)).toBe(true);
	expect(getTodo(db, robin, form)).toBeUndefined();
	expect(deleteTodo(db, robin, form)).toBe(false);
});

test('one finished from the backlog comes back on the list of today', () => {
	moveTodo(db, robin, form, true);
	finishTodo(db, robin, form, monday);
	reopenTodo(db, robin, form);
	expect(getTodo(db, robin, form)).toMatchObject({ inBacklog: false, finishedDay: null });
});

test('another person can’t see or change it', () => {
	const before = getTodo(db, robin, form);
	expect(names(monday, sam)).toEqual([]);
	expect(getTodo(db, sam, form)).toBeUndefined();
	expect(updateTodo(db, sam, form, { name: 'x', dueDay: null, minutes: null })).toBe(false);
	expect(finishTodo(db, sam, form, monday)).toBe(false);
	expect(moveTodo(db, sam, form, true)).toBe(false);
	expect(deleteTodo(db, sam, form)).toBe(false);
	expect(getTodo(db, robin, form)).toEqual(before);
	finishTodo(db, robin, form, monday);
	expect(reopenTodo(db, sam, form)).toBe(false);
});

test('a step of a goal is off the list for one day', () => {
	const goal = createTracker(
		db,
		robin,
		{
			...{ name: 'Trip', unit: '', rule: 'reach', period: null, dueDay: null },
			...{ missingIsZero: false, steps: ['Book the train', 'Pack'] }
		},
		monday
	);
	const [{ id: step }, { id: packing }] = getTracker(db, robin, goal)!.steps;
	expect(postponeStep(db, sam, step, monday)).toBe(false);
	expect(postponeStep(db, robin, step, monday)).toBe(true);
	expect(listPostponed(db, robin, monday)).toEqual(new Set([step]));
	expect(listPostponed(db, sam, monday)).toEqual(new Set());
	expect(listPostponed(db, robin, tuesday)).toEqual(new Set());

	changeStep(db, robin, packing, null, monday);
	expect(postponeStep(db, robin, packing, monday)).toBe(false);
});
