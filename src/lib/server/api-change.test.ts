import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { recorded } from './activity.ts';
import { addTracker } from './api-change.ts';
import type { Sent } from './api-log.ts';
import { listActivity } from './db/activity.ts';
import { openDatabase } from './db/open.ts';
import { listTrackers } from './db/tracker.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let userId: number;
const all: Access = { habits: 'change', budgets: 'change', mood: 'log', notes: 'log' };
const today = '2026-07-10';

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	userId = findLogin(db, 'robin')!.id;
	return () => db.close();
});

const key = (access: Access) => ({
	...{ user: { id: userId, username: 'robin', timeZone: 'UTC' }, name: 'Test', access, today }
});
const create = (sent: Sent, access = all) =>
	recorded(db, key(access), 'create_tracker', sent, addTracker);
const refused = (status: number, message: string) =>
	expect.objectContaining({
		body: { status, message: expect.stringContaining(message) as string }
	}) as Error;

const habit = { kind: 'habit', name: 'Water', unit: 'glasses', period: 'day', target: 8 };
const budget = { kind: 'budget', name: 'Eating out', unit: '$', period: 'month', target: 120.5 };
const goal = { kind: 'goal', name: 'Trip', dueDay: '2026-08-31', steps: ['Book  it', 'Pack'] };

test('a habit, a budget and a goal start today', () => {
	expect(create(habit)).toEqual({
		tracker: 1,
		before: null,
		after: {
			...{ ...habit, id: 1, startDay: today, dueDay: null, archivedDay: null },
			...{ missingIsZero: false, steps: [] }
		}
	});
	const counted = { ...budget, missingIsZero: true };
	expect(create(counted).after).toMatchObject(counted);
	expect(create({ kind: 'habit', name: 'Run', period: 'week', target: '3' }).after).toMatchObject({
		...{ period: 'week', target: 3, unit: '' }
	});
	expect(create({ kind: 'goal', name: 'Guitar', target: 200, unit: 'h' }).after).toMatchObject({
		...{ period: null, target: 200, unit: 'h', dueDay: null }
	});
	expect(create(goal).after).toMatchObject({
		...{ target: 2, dueDay: '2026-08-31', steps: [{ name: 'Book it' }, { name: 'Pack' }] }
	});
	expect(listTrackers(db, userId)).toHaveLength(5);
});

test.each<[string, Sent]>([
	// The page's own rules.
	['Enter a name', { ...habit, name: ' ' }],
	['up to 30', { ...habit, name: 'x'.repeat(31) }],
	['up to 14', { ...habit, unit: 'x'.repeat(15) }],
	['as a number', { ...habit, target: null }],
	['more than zero', { ...habit, target: 0 }],
	['how often', { ...habit, period: 'month' }],
	['from 1 to 7', { kind: 'habit', name: 'Run', period: 'week', target: 8 }],
	['real day', { ...goal, dueDay: '2026-02-30' }],
	['up to 50 steps', { ...goal, steps: Array(51).fill('x') }],
	// What can't happen on the page.
	['“kind” is', { ...habit, kind: 'constructor' }],
	['no field “everyDay”', { ...habit, everyDay: true }],
	['“steps” doesn’t apply to a daily habit', { ...habit, steps: ['x'] }],
	['“unit” doesn’t apply', { ...habit, period: 'week', target: 3 }],
	['“missingIsZero” doesn’t apply', { ...habit, missingIsZero: true }],
	['“dueDay” doesn’t apply to a budget', { ...budget, dueDay: '2026-08-31' }],
	['“period” doesn’t apply', { ...goal, period: 'week' }],
	['“target” doesn’t apply to a goal with steps', { ...goal, target: 5 }],
	['“name” needs text', { ...habit, name: ['x'] }],
	['“steps” needs text', { ...goal, steps: [{ name: 'x' }] }],
	['list of names', { ...goal, steps: 'x' }],
	['true or false', { ...budget, missingIsZero: 'yes' }]
])('says %s', (message, sent) => {
	expect(() => create(sent)).toThrow(refused(400, message));
	expect(listTrackers(db, userId)).toEqual([]);
	expect(listActivity(db, userId)[0].reason).toContain(message);
});

test('creating needs the level for changes, for budgets or for habits and goals', () => {
	for (const [part, sent] of [
		['budgets', budget],
		['habits', habit],
		['habits', goal]
	] as const) {
		for (const level of ['none', 'read', 'log'] as const) {
			expect(() => create(sent, { ...all, [part]: level })).toThrow(refused(403, sent.kind));
		}
		const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };
		expect(create(sent, { ...none, [part]: 'change' }).before).toBeNull();
	}
});

test('a new tracker is recorded with its values', () => {
	create(goal);
	const [{ about, changes, day }] = listActivity(db, userId);
	expect([about, day]).toEqual(['Trip', undefined]);
	expect(changes).toContainEqual({ field: 'dueDay', before: null, after: '31 August 2026' });
	expect(changes).toContainEqual({ field: 'steps', before: null, after: 'Book it, Pack' });
	create(habit);
	const target = { field: 'target', before: null, after: '8 glasses' };
	expect(listActivity(db, userId)[0].changes).toContainEqual(target);
});
