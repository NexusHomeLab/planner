import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { logAmount, logMood, logStep, type Sent } from './api-log.ts';
import { changeEntry, listSources, undoEntry } from './db/entry.ts';
import { listMoods, setMood } from './db/mood.ts';
import { openDatabase } from './db/open.ts';
import { archiveTracker, createTracker, listTrackers } from './db/tracker.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let userId: number;
let ids: { habit: number; budget: number; goal: number; old: number; step: number };
const all: Access = { habits: 'log', budgets: 'log', mood: 'log', notes: 'log' };
const today = '2026-07-10';

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	userId = findLogin(db, 'robin')!.id;
	const common = { unit: '', period: 'day', dueDay: null, missingIsZero: false } as const;
	const add = (tracker: Parameters<typeof createTracker>[2]) =>
		createTracker(db, userId, tracker, '2026-07-06');
	ids = {
		habit: add({ ...common, name: 'Water', unit: 'glasses', rule: 'at_least', amount: 8 }),
		budget: add({ ...common, name: 'Coffees', rule: 'under', amount: 2 }),
		goal: add({ ...common, name: 'Trip', rule: 'reach', period: null, steps: ['Book', 'Pack'] }),
		old: add({ ...common, name: 'Old', rule: 'at_least', amount: 1 }),
		step: 0
	};
	ids.step = listTrackers(db, userId).find(({ id }) => id === ids.goal)!.steps[0].id;
	archiveTracker(db, userId, ids.old, '2026-07-08');
	return () => db.close();
});

type Log = typeof logAmount | typeof logStep | typeof logMood;
const send = (log: Log, sent: Sent, access = all) =>
	log(
		db,
		{ user: { id: userId, username: 'robin', timeZone: 'UTC' }, name: 'Test', access },
		today,
		sent
	);
const refused = (status: number, message = '') =>
	expect.objectContaining({
		status,
		body: expect.objectContaining({ message: expect.stringContaining(message) as string }) as object
	}) as Error;

test('setting a total twice gives the same, and adding adds', () => {
	const sent = { tracker: ids.habit, set: 3 };
	const answer = { tracker: ids.habit, name: 'Water', unit: 'glasses', day: today };
	expect(send(logAmount, sent)).toEqual({ ...answer, before: null, after: 3 });
	expect(send(logAmount, sent)).toEqual({ ...answer, before: 3, after: 3 });
	expect(send(logAmount, { tracker: ids.habit, add: '0.1' })).toMatchObject({ after: 3.1 });
	expect(send(logAmount, { tracker: ids.habit, add: 0.2 })).toMatchObject({ after: 3.3 });
	expect(send(logAmount, { ...sent, day: '2026-07-09' })).toMatchObject({ before: null, after: 3 });
});

test('a number that’s measured is only set', () => {
	const weight = { name: 'Weight', unit: 'lb', rule: 'reach', period: null, dueDay: null } as const;
	const tracker = createTracker(
		db,
		userId,
		{ ...weight, missingIsZero: false, start: 190, amount: 175 },
		'2026-07-06'
	);
	expect(send(logAmount, { tracker, set: 184 })).toMatchObject({ after: 184 });
	expect(() => send(logAmount, { tracker, add: 1 })).toThrow(refused(400, 'Send it as “set”'));
});

test('a total can be put back, also when there was none', () => {
	send(logAmount, { tracker: ids.budget, set: 0 });
	for (const set of [0, null]) {
		send(logAmount, { tracker: ids.budget, add: 2 });
		expect(send(logAmount, { tracker: ids.budget, set })).toMatchObject({ after: set });
	}
});

test('amounts have the same limits as on the pages', () => {
	const log = (sent: Sent) => () => send(logAmount, { tracker: ids.habit, set: 1, ...sent });
	for (const set of [-1, 1e10, 'many', '', true, [5], {}]) {
		expect(log({ set }), JSON.stringify(set)).toThrow(refused(400, 'Enter an amount'));
	}
	expect(log({ add: 1 })).toThrow(refused(400, 'either'));
	expect(() => send(logAmount, { tracker: ids.habit })).toThrow(refused(400, 'either'));
	for (const day of ['2026-07-11', '2026-02-30', '1999-12-31', 5, null]) {
		expect(log({ day }), String(day)).toThrow(refused(400, 'day'));
	}
	expect(log({ dya: today })).toThrow(refused(400, 'dya'));
	expect(log({ tracker: ids.goal })).toThrow(refused(400, 'steps'));
	// Archived, before it started, missing and not a number.
	for (const sent of [
		{ tracker: ids.old },
		{ day: '2026-07-05' },
		{ tracker: 999 },
		{ tracker: String(ids.habit) }
	]) {
		expect(log(sent)).toThrow(refused(404));
	}
	expect(log({ tracker: ids.old, day: '2026-07-07' })()).toMatchObject({ after: 1 });
});

test('a step is finished once, and can be put back', () => {
	const sent = { step: ids.step, finished: true };
	const answer = { step: ids.step, name: 'Book', goal: 'Trip' };
	expect(send(logStep, { ...sent, day: '2026-07-08' })).toEqual({
		...answer,
		before: null,
		after: '2026-07-08'
	});
	expect(send(logStep, sent)).toEqual({ ...answer, before: '2026-07-08', after: '2026-07-08' });
	expect(send(logStep, { ...sent, finished: false })).toMatchObject({ after: null });
	expect(() => send(logStep, { step: ids.step })).toThrow(refused(400, 'finished'));
	expect(() => send(logStep, { ...sent, step: 999 })).toThrow(refused(404));
	expect(() => send(logStep, { ...sent, day: '2026-07-05' })).toThrow(refused(404));
});

test('a mood keeps what isn’t sent', () => {
	const first = { value: 7, feelings: ['calm'], tags: ['Outside'], note: 'A  walk' };
	const saved = { value: 7, feelings: ['Calm'], tags: ['Outside'], note: 'A walk' };
	expect(send(logMood, first)).toEqual({ day: today, before: null, after: saved });
	const second = { ...saved, value: 4 };
	expect(send(logMood, { value: 4 })).toEqual({ day: today, before: saved, after: second });
	expect(send(logMood, { feelings: [] })).toMatchObject({ after: { ...second, feelings: [] } });
	expect(() => send(logMood, { value: null })).toThrow(refused(400, 'Choose a mood'));
	expect(listMoods(db, userId, today, today).size).toBe(1);
});

test('a repeated feeling or tag counts once', () => {
	const sent = { value: 5, feelings: ['Sad', 'sad', 'Sad'], tags: ['Work', 'work'] };
	expect(send(logMood, sent)).toMatchObject({ after: { feelings: ['Sad'], tags: ['Work'] } });
});

test('moods have the same limits as on the pages', () => {
	const log = (sent: Sent) => () => send(logMood, { value: 5, ...sent });
	for (const value of [0, 11, 5.5, 'good', true]) {
		expect(log({ value }), String(value)).toThrow(refused(400, 'Choose a mood'));
	}
	expect(() => send(logMood, { note: 'No mood yet' })).toThrow(refused(400, 'Choose a mood'));
	expect(log({ feelings: ['Hungry'] })).toThrow(refused(400, 'Choose from: Happy'));
	expect(log({ tags: 'Work' })).toThrow(refused(400, 'list'));
	expect(log({ note: 'x'.repeat(141) })).toThrow(refused(400, '140'));
	expect(log({ note: 5 })).toThrow(refused(400, 'text'));
	expect(log({ day: '2026-07-11' })).toThrow(refused(400, 'day'));
	expect(listMoods(db, userId, '2000-01-01', '2099-12-31').size).toBe(0);
});

test('a key without notes can’t change one or learn that it’s there', () => {
	setMood(db, userId, today, { value: 3, feelings: [], tags: [], note: 'Private' });
	const answer = send(logMood, { value: 6 }, { ...all, notes: 'none' });
	expect(JSON.stringify(answer)).not.toMatch(/note|Private/);
	expect(listMoods(db, userId, today, today).get(today)).toMatchObject({
		value: 6,
		note: 'Private'
	});
	for (const notes of ['none', 'read'] as const) {
		expect(() => send(logMood, { note: '' }, { ...all, notes })).toThrow(refused(403, 'notes'));
	}
});

test('a key only logs what it may, and what it can’t read looks missing', () => {
	const cases: [keyof Access, Log, Sent][] = [
		['habits', logAmount, { tracker: ids.habit, set: 1 }],
		['habits', logStep, { step: ids.step, finished: true }],
		['budgets', logAmount, { tracker: ids.budget, set: 1 }]
	];
	for (const [part, log, sent] of cases) {
		expect(() => send(log, sent, { ...all, [part]: 'read' })).toThrow(refused(403));
		expect(() => send(log, sent, { ...all, [part]: 'none' })).toThrow(refused(404));
		const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };
		for (const level of ['log', 'change']) {
			expect(send(log, sent, { ...none, [part]: level })).toBeDefined();
		}
	}
	for (const mood of ['none', 'read'] as const) {
		expect(() => send(logMood, { value: 5 }, { ...all, mood })).toThrow(refused(403));
	}
});

test('a late step can be finished for 7 days, and then the goal has to be rebuilt', () => {
	const add = (name: string, dueDay: string) => {
		const tracker = { name, unit: '', rule: 'reach', period: null, missingIsZero: false } as const;
		const id = createTracker(db, userId, { ...tracker, dueDay, steps: ['Only'] }, '2026-06-01');
		return listTrackers(db, userId).find((goal) => goal.id === id)!.steps[0].id;
	};
	const [late, fallen] = [add('Late', '2026-07-03'), add('Fallen', '2026-07-02')];
	expect(send(logStep, { step: late, finished: true })).toMatchObject({ after: today });
	expect(send(logStep, { step: late, finished: false })).toMatchObject({ after: null });

	const step = { step: fallen, finished: true };
	expect(() => send(logStep, step)).toThrow(refused(409, '“Fallen” fell on 10 July.'));
	// Not on an earlier day either.
	expect(() => send(logStep, { ...step, day: '2026-07-01' })).toThrow(refused(409, 'Rebuild it'));
});

test.each(['habit', 'budget'] as const)(
	'a total from a key doesn’t replace a correction of a %s',
	(kind) => {
		const tracker = ids[kind];
		const page = (amount: number | null) => changeEntry(db, userId, tracker, today, () => amount)!;
		const sources = () => [...listSources(db, userId, today).values()].map(({ name }) => name);
		// An amount typed first isn't a correction, because no key had sent one.
		page(1);
		expect(sources()).toEqual([]);
		expect(send(logAmount, { tracker, set: 4120 })).toMatchObject({ before: 1, after: 4120 });
		expect(sources()).toEqual(['Test']);

		const corrected = page(5000);
		expect(sources()).toEqual([]);
		expect(send(logAmount, { tracker, set: 4300 })).toEqual({
			...{ tracker, day: today, before: 5000, after: 5000, correctionKept: true },
			...{ name: expect.any(String) as string, unit: expect.any(String) as string }
		});
		expect(send(logAmount, { tracker, set: null })).toMatchObject({ after: 5000 });
		expect(send(logAmount, { tracker, add: 10 })).toMatchObject({ after: 5010 });
		expect(send(logAmount, { tracker, set: 4300 })).toMatchObject({ after: 5010 });
		// The person asked for it, so it counts as theirs.
		expect(send(logAmount, { tracker, set: 6000, asked: true })).toMatchObject({ after: 6000 });
		expect(send(logAmount, { tracker, set: 4300 })).toMatchObject({ correctionKept: true });

		page(null);
		expect(send(logAmount, { tracker, set: 4300 })).toMatchObject({ before: null, after: 4300 });
		expect(sources()).toEqual(['Test']);
		expect(undoEntry(db, userId, corrected)).toBe(false);
		expect(() => send(logAmount, { tracker, set: 1, asked: 'yes' })).toThrow(refused(400, 'asked'));
	}
);

test('undoing a correction makes it the key’s amount again, and undoing a later one doesn’t', () => {
	const tracker = ids.habit;
	send(logAmount, { tracker, set: 4120 });
	const page = (amount: number) => changeEntry(db, userId, tracker, today, () => amount)!;
	// Saving it without a change isn't a correction.
	page(4120);
	const first = page(5000);
	const second = page(5500);
	expect(undoEntry(db, userId, second)).toBe(true);
	expect(send(logAmount, { tracker, set: 4300 })).toMatchObject({ correctionKept: true });
	expect(undoEntry(db, userId, first)).toBe(true);
	expect(listSources(db, userId, today).get(tracker)).toMatchObject({ name: 'Test' });
	expect(send(logAmount, { tracker, set: 4300 })).toMatchObject({ before: 4120, after: 4300 });
});
