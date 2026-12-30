import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Access } from '#lib/access.ts';
import { recorded } from './activity.ts';
import type { Sent } from './api-log.ts';
import { readSuggestions, suggest } from './api-suggestion.ts';
import { listActivity } from './db/activity.ts';
import { openDatabase } from './db/open.ts';
import { addSuggestion, declineSuggestion, listSuggestions } from './db/suggestion.ts';
import { createTodo, moveTodo } from './db/todo.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let robin: number;
let sam: number;
// Late in the evening in UTC is the next day in Paris.
const today = '2026-07-08';
const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };
const all: Access = { ...none, todos: 'read', suggestions: 'log' };
const walk = { name: 'Take a walk', reason: 'Walk is at 4,120 of 10,000 steps.' };
const slot = { from: '2026-07-08T12:30:00+02:00', until: '2026-07-08T11:15:00Z' };

beforeEach(() => {
	vi.useFakeTimers({ now: new Date('2026-07-08T08:00:00Z') });
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'Europe/Paris');
	addUser(db, 'sam', 'x', 'UTC');
	robin = findLogin(db, 'robin')!.id;
	sam = findLogin(db, 'sam')!.id;
	return () => db.close();
});
afterEach(() => void vi.useRealTimers());

const keyOf = (access: Access) => ({
	...{ user: { id: robin, username: 'robin', timeZone: 'Europe/Paris' }, name: 'Test' },
	...{ access, today }
});
const send = (sent: Sent, access = all) => recorded(db, keyOf(access), 'suggest', sent, suggest);
const read = (sent: Sent = {}, access = all) =>
	recorded(db, keyOf(access), 'read_suggestions', sent, readSuggestions);
const refused = (status: number, message: string) =>
	expect.objectContaining({
		body: { status, message: expect.stringContaining(message) as string }
	}) as Error;
function inBacklog(userId: number, name: string): number {
	const id = createTodo(db, userId, { name, dueDay: null, minutes: 10 }, today);
	moveTodo(db, userId, id, true);
	return id;
}

test('a suggestion can be sent, and its answer read', () => {
	const todo = inBacklog(robin, 'Call the dentist');
	const { after } = send({ ...walk, ...slot });
	expect(after).toEqual({
		...{ id: 1, ...walk, todo: null, answer: null },
		...{ from: '2026-07-08T10:30:00.000Z', until: '2026-07-08T11:15:00.000Z' }
	});
	send({ todo, reason: 'About 10 minutes.' });
	declineSuggestion(db, robin, 1, today);
	addSuggestion(db, robin, 2, today);
	expect(read()).toMatchObject({
		day: today,
		suggestions: [
			{ name: 'Take a walk', answer: 'declined' },
			{ name: 'Call the dentist', todo, from: null, until: null, answer: 'added' }
		]
	});
	expect(read({ day: '2026-07-07' })).toEqual({ day: '2026-07-07', suggestions: [] });
});

test('it’s recorded without its reason, which can say what’s in a calendar', () => {
	send({ ...walk, ...slot });
	expect(listActivity(db, robin)[0]).toMatchObject({
		...{ action: 'suggest', outcome: 'change', about: 'Take a walk', day: today },
		changes: [{ field: 'name', before: null, after: 'Take a walk' }]
	});
	expect(() => send({ ...walk, reason: 'After the doctor'.repeat(20) })).toThrow(
		refused(400, '140')
	);
	expect(listActivity(db, robin)[0].outcome).toBe('refused');
	expect(JSON.stringify(listActivity(db, robin))).not.toMatch(/doctor|4,120/);
});

test('it needs a level of its own, and one for to-dos to use the backlog', () => {
	const todo = inBacklog(robin, 'Call the dentist');
	const reason = 'Why';
	expect(() => send(walk, { ...all, suggestions: 'read' })).toThrow(refused(403, 'suggest'));
	expect(() => read({}, { ...none, todos: 'change' })).toThrow(refused(403, 'suggestions'));
	expect(() => send({ todo, reason }, { ...none, suggestions: 'log' })).toThrow(
		refused(403, 'can’t read to-dos')
	);
	send(walk, { ...none, suggestions: 'log' });
	const { suggestions } = read({}, { ...none, suggestions: 'read' });
	expect(suggestions).toHaveLength(1);
	expect(suggestions[0]).not.toHaveProperty('todo');
});

test('another person’s to-do looks like a missing one, and only the backlog can be used', () => {
	const theirs = inBacklog(sam, 'Hidden');
	for (const todo of [theirs, 999, String(theirs), null]) {
		expect(() => send({ todo, reason: 'Why' })).toThrow(refused(404, 'no such to-do'));
	}
	const onList = createTodo(db, robin, { name: 'Here', dueDay: null, minutes: null }, today);
	expect(() => send({ todo: onList, reason: 'Why' })).toThrow(refused(400, 'isn’t in the backlog'));
	expect(JSON.stringify(listActivity(db, robin))).not.toContain('Hidden');
	expect(listSuggestions(db, sam, today)).toEqual([]);
});

test('the time has an offset, is today for the person and hasn’t passed', () => {
	const times = (from: unknown, until: unknown) => () => send({ ...walk, from, until });
	expect(times('2026-07-08T12:30', slot.until)).toThrow(refused(400, '“from” is a time with'));
	expect(times(slot.from, undefined)).toThrow(refused(400, '“until” is a time with'));
	expect(times(slot.until, slot.from)).toThrow(refused(400, 'after “from”'));
	expect(times('2026-07-08T06:00:00Z', '2026-07-08T08:00:00Z')).toThrow(refused(400, 'passed'));
	expect(times('2026-07-08T22:30:00Z', '2026-07-08T23:00:00Z')).toThrow(refused(400, 'for today'));
	// Until midnight in Paris.
	expect(times('2026-07-08T21:30:00Z', '2026-07-08T22:00:00Z')).not.toThrow();
});

test('the text and the number of suggestions have a limit', () => {
	for (const [sent, message] of [
		[{ reason: 'Why' }, 'either'],
		[{ ...walk, todo: 1 }, 'either'],
		[{ name: 'Walk' }, '“reason”'],
		[{ ...walk, reason: 5 }, '“reason” needs text'],
		[{ ...walk, name: ' ' }, 'Enter what there is to do'],
		[{ ...walk, name: 'x'.repeat(101) }, 'up to 100'],
		[{ ...walk, calendar: 'x' }, 'no field “calendar”']
	] as const) {
		expect(() => send(sent)).toThrow(refused(400, message));
	}
	for (let i = 0; i < 20; i++) send(walk);
	expect(() => send(walk)).toThrow(refused(400, 'already 20'));
	expect(listSuggestions(db, robin, today)).toHaveLength(20);
});
