import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { openDatabase } from './open.ts';
import {
	addSuggestion,
	createSuggestion,
	declineSuggestion,
	listSuggestions,
	openSuggestions,
	type NewSuggestion
} from './suggestion.ts';
import { createTodo, deleteTodo, finishTodo, listTodos, moveTodo, updateTodo } from './todo.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
const today = '2026-07-08';
const at = (time: string) => Date.parse(`${today}T${time}Z`);
const noon = { start: at('12:00'), end: at('12:30') };
const four = { start: at('16:00'), end: at('16:30') };
const now = at('09:00');
let db: DatabaseSync;
let shed: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	shed = createTodo(db, robin, { name: 'Clean the shed', dueDay: null, minutes: 45 }, '2026-07-01');
	moveTodo(db, robin, shed, true);
	return () => db.close();
});

const suggest = (name: string, more: Partial<NewSuggestion> = {}, user = robin) =>
	createSuggestion(db, user, today, { name, reason: 'Why', slot: null, todoId: null, ...more });
const shown = (time = now, day = today) =>
	openSuggestions(db, robin, day, time).map(({ name }) => name);
const answers = () => listSuggestions(db, robin, today).map(({ answer }) => answer);

test('the earliest is first, and one is gone when its time or the day is over', () => {
	suggest('Any time');
	suggest('Later', { slot: four });
	suggest('Soon', { slot: noon });
	expect(shown()).toEqual(['Soon', 'Later', 'Any time']);
	expect(shown(noon.end - 1)).toEqual(['Soon', 'Later', 'Any time']);
	expect(shown(noon.end)).toEqual(['Later', 'Any time']);
	expect(shown(four.end)).toEqual(['Any time']);
	expect(shown(now, '2026-07-09')).toEqual([]);
});

test('each open time has one at a time, and none after one was added', () => {
	const walk = suggest('Walk', { slot: noon });
	const read = suggest('Read', { slot: noon });
	suggest('Call', { slot: noon });
	expect(shown()).toEqual(['Walk']);
	expect(declineSuggestion(db, robin, walk, today)).toBe(true);
	expect(shown()).toEqual(['Read']);
	expect(addSuggestion(db, robin, read, today)).toBe(true);
	expect(shown()).toEqual([]);
	expect(answers()).toEqual(['declined', 'added', null]);
});

test('adding makes a to-do, once', () => {
	const walk = suggest('Walk');
	expect(listTodos(db, robin, today).map(({ name }) => name)).toEqual(['Clean the shed']);
	expect(addSuggestion(db, robin, walk, today)).toBe(true);
	expect(addSuggestion(db, robin, walk, today)).toBe(false);
	expect(declineSuggestion(db, robin, walk, today)).toBe(false);
	const [, todo, ...rest] = listTodos(db, robin, today);
	expect(rest).toEqual([]);
	expect(todo).toMatchObject({ name: 'Walk', inBacklog: false, addedDay: today });
	expect(listSuggestions(db, robin, today)).toEqual([
		{ id: walk, name: 'Walk', reason: 'Why', slot: null, todoId: todo.id, answer: 'added' }
	]);
});

test('adding something from the backlog moves it, and makes no copy', () => {
	const id = suggest('Clean the shed', { todoId: shed });
	updateTodo(db, robin, shed, { name: 'Clean the garage', dueDay: null, minutes: 45 });
	expect(shown()).toEqual(['Clean the garage']);
	expect(addSuggestion(db, robin, id, today)).toBe(true);
	expect(listTodos(db, robin, today)).toMatchObject([{ id: shed, minutes: 45, inBacklog: false }]);
});

test('one for a to-do that has left the backlog isn’t shown and can’t be added', () => {
	const id = suggest('Clean the shed', { todoId: shed });
	moveTodo(db, robin, shed, false);
	expect(shown()).toEqual([]);
	moveTodo(db, robin, shed, true);
	expect(shown()).toEqual(['Clean the shed']);
	finishTodo(db, robin, shed, today);
	expect(shown()).toEqual([]);
	expect(addSuggestion(db, robin, id, today)).toBe(false);

	// A deleted one doesn't come back as a new to-do.
	deleteTodo(db, robin, shed);
	expect(shown()).toEqual([]);
	expect(addSuggestion(db, robin, id, today)).toBe(false);
	expect(listTodos(db, robin, today)).toEqual([]);
	expect(listSuggestions(db, robin, today)).toMatchObject([
		{ name: 'Clean the shed', todoId: null }
	]);
});

test('another person’s can’t be seen or answered, nor can one of another day', () => {
	const theirs = suggest('Hidden', { slot: noon }, sam);
	const mine = suggest('Walk', { slot: noon });
	expect(shown()).toEqual(['Walk']);
	expect(listSuggestions(db, robin, today)).toHaveLength(1);
	for (const answer of [addSuggestion, declineSuggestion]) {
		expect(answer(db, robin, theirs, today)).toBe(false);
		expect(answer(db, robin, mine, '2026-07-09')).toBe(false);
	}
	// What they add for the same time doesn't matter here.
	addSuggestion(db, sam, theirs, today);
	expect(shown()).toEqual(['Walk']);
	expect(listTodos(db, robin, today)).toHaveLength(1);
});
