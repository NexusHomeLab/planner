import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access, Level } from '#lib/access.ts';
import { recorded } from './activity.ts';
import type { Sent } from './api-log.ts';
import { addTodo, editTodo, readTodos, setFinished } from './api-todo.ts';
import { listActivity } from './db/activity.ts';
import { openDatabase } from './db/open.ts';
import { createTodo, finishTodo, getTodo, listTodos } from './db/todo.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let robin: number;
let sam: number;
const today = '2026-07-10';
const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };
const call = { dueDay: '2026-07-12', minutes: 10, name: 'Call the dentist' };

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	robin = findLogin(db, 'robin')!.id;
	sam = findLogin(db, 'sam')!.id;
	return () => db.close();
});

const runs = {
	list_todos: readTodos,
	create_todo: addTodo,
	edit_todo: editTodo,
	finish_todo: setFinished
};
const use = (action: keyof typeof runs, sent: Sent = {}, todos: Level = 'change') => {
	const user = { id: robin, username: 'robin', timeZone: 'UTC' };
	const key = { user, name: 'Test', access: { ...none, todos }, today };
	return recorded(db, key, action, sent, runs[action] as typeof addTodo);
};
const refused = (status: number, message: string) =>
	expect.objectContaining({
		body: { status, message: expect.stringContaining(message) as string }
	}) as Error;

test('the list and the backlog can be read', () => {
	createTodo(db, robin, call, '2026-07-01');
	use('create_todo', { name: 'Clean the shed', backlog: true });
	finishTodo(
		db,
		robin,
		createTodo(db, robin, { ...call, name: 'Old' }, '2026-07-01'),
		'2026-07-09'
	);
	createTodo(db, sam, { ...call, name: 'Hidden' }, today);
	expect(use('list_todos', {}, 'read')).toEqual({
		today,
		todos: [
			{ id: 1, ...call, addedDay: '2026-07-01', finishedDay: null, backlog: false },
			{
				...{ id: 2, name: 'Clean the shed', dueDay: null, minutes: null },
				...{ addedDay: today, finishedDay: null, backlog: true }
			}
		]
	});
	expect(listActivity(db, robin)[0]).toMatchObject({ action: 'list_todos', outcome: 'read' });
});

test('each level allows more, and none is refused', () => {
	const todo = createTodo(db, robin, call, today);
	const all = [
		['list_todos', {}],
		['create_todo', { name: 'Buy bread' }],
		['finish_todo', { todo, finished: true }],
		['edit_todo', { todo, name: 'Call' }]
	] as const;
	const allowed = (level: Level) =>
		all.filter(([action, sent]) => {
			try {
				return use(action, sent, level);
			} catch (problem) {
				expect(problem).toEqual(refused(403, 'This key can’t'));
				return false;
			}
		}).length;
	const levels = ['none', 'read', 'log', 'change'] as const;
	expect(levels.map(allowed)).toEqual([0, 1, 3, 4]);
	expect(listActivity(db, robin).filter(({ outcome }) => outcome === 'refused')).toHaveLength(8);
});

test('a change keeps what isn’t sent, moves the to-do and is recorded', () => {
	const todo = createTodo(db, robin, call, today);
	expect(use('edit_todo', { todo, minutes: null, backlog: true })).toMatchObject({
		todo,
		before: { ...call, backlog: false },
		after: { ...call, minutes: null, backlog: true }
	});
	expect(listActivity(db, robin)[0]).toMatchObject({
		...{ action: 'edit_todo', outcome: 'change', about: 'Call the dentist' },
		changes: [
			{ field: 'name', before: 'Call the dentist', after: 'Call the dentist' },
			{ field: 'dueDay', before: '12 July 2026', after: '12 July 2026' },
			{ field: 'minutes', before: '10', after: null },
			{ field: 'finishedDay', before: null, after: null },
			{ field: 'backlog', before: 'no', after: 'yes' }
		]
	});
	use('edit_todo', { todo, name: ' Call\nSam ', dueDay: null });
	expect(getTodo(db, robin, todo)).toMatchObject({
		...{ name: 'Call Sam', dueDay: null, inBacklog: true }
	});
});

test('finishing keeps the first day, and can be taken back', () => {
	const todo = createTodo(db, robin, call, '2026-07-01');
	finishTodo(db, robin, todo, '2026-07-09');
	expect(use('finish_todo', { todo, finished: true })).toMatchObject({
		after: { finishedDay: '2026-07-09' }
	});
	expect(() => use('edit_todo', { todo, name: 'Lost', backlog: true })).toThrow(
		refused(400, 'can’t be moved')
	);
	expect(getTodo(db, robin, todo)!.name).toBe('Call the dentist');
	expect(use('finish_todo', { todo, finished: false })).toMatchObject({
		before: { finishedDay: '2026-07-09' },
		after: { finishedDay: null }
	});
});

test('another person’s to-do looks like a missing one', () => {
	const theirs = createTodo(db, sam, { ...call, name: 'Hidden' }, today);
	for (const todo of [theirs, 999, String(theirs), undefined]) {
		for (const [action, sent] of [
			['edit_todo', { name: 'Mine' }],
			['finish_todo', { finished: true }]
		] as const) {
			expect(() => use(action, { ...sent, todo })).toThrow(refused(404, 'no such to-do'));
		}
	}
	expect(listTodos(db, sam, today)).toMatchObject([{ name: 'Hidden', finishedDay: null }]);
	expect(JSON.stringify(listActivity(db, robin))).not.toContain('Hidden');
});

test('what doesn’t fit is refused', () => {
	const todo = createTodo(db, robin, call, today);
	for (const [sent, message] of [
		[{}, 'Enter what there is to do'],
		[{ name: 5 }, '“name” needs text'],
		[{ name: 'x'.repeat(101) }, 'up to 100 characters'],
		[{ name: 'x', dueDay: '2026-02-30' }, 'real day'],
		[{ name: 'x', minutes: 0 }, 'whole number'],
		[{ name: 'x', minutes: true }, 'whole number'],
		[{ name: 'x', backlog: 'yes' }, '“backlog” is true or false'],
		[{ name: 'x', done: true }, 'no field “done”']
	] as const) {
		expect(() => use('create_todo', sent)).toThrow(refused(400, message));
	}
	expect(() => use('finish_todo', { todo })).toThrow(refused(400, '“finished” is true or false'));
	expect(listTodos(db, robin, today)).toHaveLength(1);
});
