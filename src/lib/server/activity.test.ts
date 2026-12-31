import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { recorded } from './activity.ts';
import { logAmount, logMood, logStep, type Sent } from './api-log.ts';
import { listActivity, type Action } from './db/activity.ts';
import { createKey, useKey } from './db/api-key.ts';
import { listEntries } from './db/entry.ts';
import { openDatabase } from './db/open.ts';
import { createTracker, listTrackers } from './db/tracker.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let robin: number;
let sam: number;
let key: string;
const today = '2026-07-10';
const access = { habits: 'log', budgets: 'log', mood: 'log', notes: 'log' } as const;
const common = { unit: '', period: null, dueDay: null, missingIsZero: false } as const;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	robin = findLogin(db, 'robin')!.id;
	sam = findLogin(db, 'sam')!.id;
	key = createKey(db, robin, 'Phone', access);
	return () => db.close();
});

type Run = Parameters<typeof recorded>[4];
const send = (action: Action, run: Run, sent?: Sent) =>
	recorded(db, { ...useKey(db, key, new Date())!, today }, action, sent, run);
const refused = (message: string) =>
	expect.objectContaining({
		body: { status: 400, message: expect.stringContaining(message) as string }
	}) as Error;
const last = () => listActivity(db, robin)[0];

test('a step and a mood have their values before and after', () => {
	createTracker(db, robin, { ...common, name: 'Trip', rule: 'reach', steps: ['Book'] }, today);
	const [{ id }] = listTrackers(db, robin)[0].steps;
	send('log_step', logStep, { step: id, finished: true });
	const changes = [{ field: 'finished', before: null, after: '10 July 2026' }];
	expect(last()).toMatchObject({ keyName: 'Phone', about: 'Trip: Book', changes });

	send('log_mood', logMood, { value: 4, feelings: ['Calm', 'Sad'] });
	send('log_mood', logMood, { value: 7, feelings: [] });
	expect(last()).toMatchObject({ outcome: 'change', day: today });
	expect(last().changes).toEqual([
		{ field: 'value', before: '4', after: '7' },
		{ field: 'feelings', before: 'Calm, Sad', after: null },
		{ field: 'tags', before: null, after: null }
	]);
});

test('notes and access keys are never recorded', () => {
	send('log_mood', logMood, { value: 5, note: 'Private' });
	expect(last()).toMatchObject({ outcome: 'change', note: true });
	send('log_mood', logMood, { value: 6 });
	expect(last().note).toBeUndefined();
	for (const sent of [
		{ value: 11, note: 'Private' },
		{ value: 5, notes: 'Private' },
		{ value: 5, tags: [key] },
		{ value: key }
	]) {
		expect(() => send('log_mood', logMood, sent)).toThrow();
	}
	expect(last().sent).toBe('value: "(access key)"');
	const rows = JSON.stringify(db.prepare('SELECT * FROM activity').all());
	expect(rows).toContain('note: (not recorded)');
	expect(rows).not.toMatch(/Private|pillar_/);
});

test('a long text is cut off', () => {
	expect(() => send('log_mood', logMood, { tags: ['x'.repeat(1e5)] })).toThrow();
	expect(last().sent).toHaveLength(1000);
	expect(last().reason).toHaveLength(1000);
});

test('another person’s tracker is recorded without its name', () => {
	const tracker = { ...common, name: 'Hidden', rule: 'reach', amount: 5 } as const;
	const id = createTracker(db, sam, tracker, today);
	expect(() => send('log_amount', logAmount, { tracker: id, add: 1 })).toThrow();
	expect(last()).toMatchObject({ outcome: 'refused', sent: `tracker: ${id}, add: 1` });
	expect(last().about).toBeUndefined();
	expect(listActivity(db, sam)).toEqual([]);
});

test('a day that can’t be used is recorded as it was sent', () => {
	const days = () => listActivity(db, robin).map(({ day }) => day);
	for (const day of ['garbage', 5, null, [['2026-07-01']]]) {
		expect(() => send('log_mood', logMood, { day, value: 5 })).toThrow(refused('real day'));
		expect(last().sent).toBe(`day: ${JSON.stringify(day)}, value: 5`);
	}
	expect(days()).toEqual([undefined, undefined, undefined, undefined]);
	expect(() => send('log_mood', logMood, { day: '2026-07-11', value: 5 })).toThrow();
	expect(() => send('log_mood', logMood, { value: 11 })).toThrow();
	expect(days().slice(0, 2)).toEqual([today, '2026-07-11']);
});

test('a request without a JSON object is refused and recorded', () => {
	expect(() => send('log_amount', logAmount)).toThrow(refused('Send a JSON object.'));
	expect(last()).toMatchObject({ outcome: 'refused', day: today, reason: 'Send a JSON object.' });
	expect(last().sent).toBeUndefined();
});

test('a change isn’t saved when it can’t be recorded', () => {
	const tracker = { ...common, name: 'Guitar', rule: 'reach', amount: 5 } as const;
	const id = createTracker(db, robin, tracker, today);
	db.exec('DROP TABLE activity');
	const log = vi.spyOn(console, 'error').mockImplementation(() => {});
	onTestFinished(() => log.mockRestore());
	expect(() => send('log_amount', logAmount, { tracker: id, add: 1 })).toThrow('activity');
	expect(listEntries(db, robin, today).size).toBe(0);
	// What was refused anyway still says why.
	expect(() => send('log_amount', logAmount, { tracker: id })).toThrow(refused('either'));
});

test('a repeat with the same id is done and recorded once', () => {
	const tracker = createTracker(
		db,
		robin,
		{ ...common, name: 'Water', rule: 'at_least', period: 'day', amount: 8 },
		today
	);
	const add = (requestId: unknown, add = 2) =>
		send('log_amount', logAmount, { tracker, add, requestId });
	const first = add('one');
	expect(add('one')).toEqual(first);
	expect(listActivity(db, robin)).toHaveLength(1);
	expect(add('one', 3)).toMatchObject({ before: 2, after: 5 });
	expect(add('two')).toMatchObject({ before: 5, after: 7 });

	for (const wrong of ['', ' ', 'x'.repeat(101), {}, null]) {
		expect(() => add(wrong)).toThrow(refused('“requestId” is a text'));
	}
	expect(last()).toMatchObject({ outcome: 'refused' });
	// Nothing to recognise, because it sets a value.
	const mood = { value: 5, requestId: 'three' };
	expect(() => send('log_mood', logMood, mood)).toThrow(refused('There is no field “requestId”'));
});
