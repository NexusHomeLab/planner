import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { once, removeOldRequests } from './done-request.ts';
import { openDatabase } from './open.ts';
import { createTodo, listTodos } from './todo.ts';
import { addUser } from './user.ts';

let db: DatabaseSync;
const [robin, sam] = [1, 2];
const today = '2026-07-08';

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	return () => db.close();
});

const add = (userId: number, id: string | undefined, name: string) =>
	once(db, userId, id, ['add', name], () => ({
		todo: createTodo(db, userId, { name, dueDay: null, minutes: null }, today)
	}));
const names = (userId: number) => listTodos(db, userId, today).map(({ name }) => name);

test('a repeat gets the first answer, and nothing is added', () => {
	expect(add(robin, 'a', 'Pack')).toEqual(add(robin, 'a', 'Pack'));
	expect(names(robin)).toEqual(['Pack']);
});

test('something else, another id, another person or no id isn’t a repeat', () => {
	add(robin, 'a', 'Pack');
	add(robin, 'a', 'Call');
	add(robin, 'b', 'Pack');
	add(robin, undefined, 'Pack');
	add(robin, undefined, 'Pack');
	add(sam, 'a', 'Pack');
	expect(names(robin)).toEqual(['Pack', 'Call', 'Pack', 'Pack', 'Pack']);
	expect(names(sam)).toEqual(['Pack']);
});

test('what was refused can be sent again', () => {
	const refuse = () => {
		createTodo(db, robin, { name: 'Pack', dueDay: null, minutes: null }, today);
		throw new Error('Refused');
	};
	expect(() => once(db, robin, 'a', ['add', 'Pack'], refuse)).toThrow('Refused');
	expect(names(robin)).toEqual([]);
	add(robin, 'a', 'Pack');
	expect(names(robin)).toEqual(['Pack']);
});

test('answers go after a week', () => {
	add(robin, 'a', 'Pack');
	const in6Days = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000);
	removeOldRequests(db, in6Days);
	add(robin, 'a', 'Pack');
	expect(names(robin)).toHaveLength(1);
	removeOldRequests(db, new Date(in6Days.getTime() + 2 * 24 * 60 * 60 * 1000));
	add(robin, 'a', 'Pack');
	expect(names(robin)).toHaveLength(2);
});
