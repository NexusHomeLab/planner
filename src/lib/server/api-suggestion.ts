import type { DatabaseSync } from 'node:sqlite';
import { error } from '@sveltejs/kit';
import { allows } from '#lib/access.ts';
import { localDay } from '#lib/day.ts';
import type { Suggestion } from '#lib/suggestion.ts';
import { textOf } from './api-change.ts';
import { dayOf, explained, onlyFields, type Sent } from './api-log.ts';
import type { KeyUse } from './db/api-key.ts';
import { createSuggestion, listSuggestions, type NewSuggestion } from './db/suggestion.ts';
import { getTodo } from './db/todo.ts';
import { parseTodo } from './todo-form.ts';

/*
 * What an assistant suggests for the person's open time. Only the person can add one to the list, in Pillar, and the
 * assistant can read what they said.
 */

/** How many can be sent for a day, so that a mistake can't fill the page or the database. */
const mostADay = 20;
const longestReason = 140;

/** What was sent for a day, with the answers. */
export function readSuggestions(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['day']);
	if (!allows(key.access.suggestions, 'read')) error(403, 'This key can’t read suggestions.');
	const day = dayOf(sent, today);
	return {
		day,
		suggestions: listSuggestions(db, key.user.id, day).map((one) => answerFor(one, key))
	};
}

/** Suggests something for today: something new with a `name`, or a `todo` from the backlog. */
export function suggest(db: DatabaseSync, key: KeyUse, today: string, sent: Sent) {
	onlyFields(sent, ['name', 'todo', 'reason', 'from', 'until']);
	const { user, access } = key;
	if (!allows(access.suggestions, 'log')) error(403, 'This key can’t suggest anything.');
	if ((sent.name === undefined) === (sent.todo === undefined)) {
		error(400, 'Send either a “name”, or a “todo” from the backlog.');
	}
	const reason = textOf('reason', sent.reason);
	if (!reason) error(400, 'Send the “reason” too.');
	if (reason.length > longestReason) {
		error(400, `A reason can have up to ${longestReason} characters.`);
	}
	const slot = slotOf(sent, today, user.timeZone);
	const what = sent.todo === undefined ? nameOf(sent.name) : fromBacklog(db, key, sent.todo);
	if (listSuggestions(db, user.id, today).length >= mostADay) {
		error(400, `There are already ${mostADay} suggestions for today. More can be sent tomorrow.`);
	}
	const id = createSuggestion(db, user.id, today, { ...what, reason, slot });
	const saved = listSuggestions(db, user.id, today).find((one) => one.id === id)!;
	return { name: saved.name, day: today, before: null, after: answerFor(saved, key) };
}

/** The same limits as for a to-do that the person types. */
function nameOf(value: unknown): Pick<NewSuggestion, 'name' | 'todoId'> {
	const form = new FormData();
	form.set('name', textOf('name', value));
	return { name: explained(() => parseTodo(form)).name, todoId: null };
}

/** Someone else's to-do is as good as missing. */
function fromBacklog(
	db: DatabaseSync,
	{ user, access }: KeyUse,
	id: unknown
): Pick<NewSuggestion, 'name' | 'todoId'> {
	if (!allows(access.todos, 'read')) error(403, 'This key can’t read to-dos.');
	const todo =
		typeof id === 'number' && Number.isInteger(id) ? getTodo(db, user.id, id) : undefined;
	if (!todo) error(404, 'There is no such to-do.');
	if (!todo.inBacklog || todo.finishedDay) error(400, 'This to-do isn’t in the backlog.');
	return { name: todo.name, todoId: todo.id };
}

/** Both times or neither. A calendar gives them with an offset, so nobody has to know the person's time zone. */
function slotOf({ from, until }: Sent, today: string, timeZone: string): Suggestion['slot'] {
	if (from === undefined && until === undefined) return null;
	const [start, end] = [timeOf('from', from), timeOf('until', until)];
	if (end <= start) error(400, '“until” has to be after “from”.');
	if (
		localDay(new Date(start), timeZone) !== today ||
		localDay(new Date(end - 1), timeZone) !== today
	) {
		error(400, `A suggestion is for today, ${today} in ${timeZone}.`);
	}
	if (end <= Date.now()) error(400, 'That time has already passed.');
	return { start, end };
}

function timeOf(field: string, value: unknown): number {
	const isTime =
		typeof value === 'string' &&
		/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/.test(value);
	const time = isTime ? Date.parse(value) : NaN;
	if (Number.isNaN(time)) {
		error(400, `“${field}” is a time with its offset, such as 2026-07-08T16:00:00+02:00.`);
	}
	return time;
}

const answerFor = ({ id, name, reason, slot, todoId, answer }: Suggestion, { access }: KeyUse) => ({
	...{ id, name, reason },
	from: slot && new Date(slot.start).toISOString(),
	until: slot && new Date(slot.end).toISOString(),
	...(allows(access.todos, 'read') && { todo: todoId }),
	answer
});
