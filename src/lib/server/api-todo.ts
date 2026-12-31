import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows } from '#lib/access.ts';
import type { Todo } from '#lib/todo.ts';
import { textOf } from './api-change.ts';
import { asText, explained, onlyFields, type Sent } from './api-log.ts';
import type { KeyUse } from './db/api-key.ts';
import {
	createTodo,
	finishTodo,
	getTodo,
	listTodos,
	moveTodo,
	reopenTodo,
	updateTodo
} from './db/todo.ts';
import { parseTodo } from './todo-form.ts';

/*
 * What other apps and assistants can do with to-dos, with the same limits as the pages. Every change answers with the
 * to-do before and after.
 */

/** The list and the backlog of today, with what was finished today. Steps of goals are with their trackers. */
export function readTodos(db: DatabaseSync, { user, access }: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, []);
	if (!allows(access.todos, 'read')) error(403, 'This key can’t read to-dos.');
	return { today, todos: listTodos(db, user.id, today).map(answerFor) };
}

export function addTodo(db: DatabaseSync, { user, access }: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['name', 'dueDay', 'minutes', 'backlog']);
	if (!allows(access.todos, 'log')) error(403, 'This key can’t add to-dos.');
	const inBacklog = isTrue(sent, 'backlog', false);
	const id = createTodo(db, user.id, parse(sent), today);
	if (inBacklog) moveTodo(db, user.id, id, true);
	return { todo: id, before: null, after: answerFor(getTodo(db, user.id, id)!) };
}

/** Changes what was sent, and nothing else. `backlog` moves it. */
export function editTodo(db: DatabaseSync, { user, access }: KeyUse, _: string, sent: Sent) {
	onlyFields(sent, ['todo', 'name', 'dueDay', 'minutes', 'backlog']);
	if (!allows(access.todos, 'change')) error(403, 'This key can’t change to-dos.');
	const todo = findTodo(db, user.id, sent.todo);
	const { id, name, dueDay, minutes, inBacklog } = todo;
	const toBacklog = isTrue(sent, 'backlog', inBacklog);
	updateTodo(db, user.id, id, parse({ name, dueDay, minutes, ...sent }));
	if (toBacklog !== inBacklog && !moveTodo(db, user.id, id, toBacklog)) {
		error(400, 'This to-do is finished, so it can’t be moved.');
	}
	return changed(db, user.id, todo);
}

/** Finishes a to-do today, or puts a finished one back on the list. */
export function setFinished(db: DatabaseSync, { user, access }: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['todo', 'finished']);
	if (!allows(access.todos, 'log')) error(403, 'This key can’t finish to-dos.');
	if (sent.finished === undefined) error(400, '“finished” is true or false.');
	const finished = isTrue(sent, 'finished', true);
	const todo = findTodo(db, user.id, sent.todo);
	// One that's already finished keeps its day, so sending it again changes nothing.
	if (finished) finishTodo(db, user.id, todo.id, today);
	else reopenTodo(db, user.id, todo.id);
	return changed(db, user.id, todo);
}

/** Someone else's to-do is as good as missing. */
const findTodo = (db: DatabaseSync, userId: number, id: unknown): Todo =>
	(typeof id === 'number' && Number.isInteger(id) ? getTodo(db, userId, id) : undefined) ??
	error(404, 'There is no such to-do.');

const changed = (db: DatabaseSync, userId: number, before: Todo) => ({
	todo: before.id,
	before: answerFor(before),
	after: answerFor(getTodo(db, userId, before.id)!)
});

const answerFor = ({ inBacklog, ...todo }: Todo) => ({ ...todo, backlog: inBacklog });

function isTrue(sent: Sent, field: string, unsent: boolean): boolean {
	const value = sent[field] ?? unsent;
	if (typeof value !== 'boolean') error(400, `“${field}” is true or false.`);
	return value;
}

/** Checks what was sent as if it came from the form on the page. */
function parse({ name, dueDay, minutes }: Sent) {
	const form = new FormData();
	form.set('name', textOf('name', name));
	form.set('dueDay', textOf('dueDay', dueDay ?? undefined));
	// Anything that isn't a number would look like no estimate.
	form.set('minutes', minutes == null ? '' : asText(minutes) || 'not a number');
	return explained(() => parseTodo(form));
}
