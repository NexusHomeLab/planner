import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { addDays } from '#lib/day.ts';
import { readDay, readProgress, readTrackers } from './api.ts';
import { changeEntry } from './db/entry.ts';
import { changeLabels, setMood } from './db/mood.ts';
import { rebuildGoal } from './db/goal.ts';
import { openDatabase } from './db/open.ts';
import { createTracker } from './db/tracker.ts';
import { addUser, findLogin } from './db/user.ts';
import { setWeeklyChange } from './db/weekly-change.ts';

let db: DatabaseSync;
let ids: { habit: number; budget: number; counted: number };
const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };
const all: Access = { habits: 'read', budgets: 'read', mood: 'read', notes: 'read' };
const today = '2026-07-31';
const month = { day: today, view: 'month', today } as const;

const keyOf = (username: string, access: Access) => ({
	user: { id: findLogin(db, username)!.id, username, timeZone: 'UTC' },
	name: 'Test',
	access
});

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	const { id } = findLogin(db, 'robin')!;
	const common = { unit: '', period: 'day', dueDay: null, missingIsZero: false } as const;
	const start = '2026-07-01';
	const add = (tracker: Parameters<typeof createTracker>[2]) =>
		createTracker(db, id, tracker, start);
	ids = {
		habit: add({ ...common, name: 'Stretch', rule: 'at_least', amount: 1 }),
		budget: add({ ...common, name: 'Coffees', rule: 'under', period: 'week', amount: 5 }),
		counted: add({ ...common, name: 'Snacks', rule: 'under', amount: 2, missingIsZero: true })
	};
	add({ ...common, name: 'Guitar', rule: 'reach', period: null, steps: ['Tune it', 'Play it'] });
	// Names that nobody has from the start.
	changeLabels(db, id, 'feeling', { names: new Map(), added: ['Dreamy'] });
	changeLabels(db, id, 'tag', { names: new Map(), added: ['Riverside'] });
	// Every other day: better moods with the habit and the tag, so both have a difference.
	for (let i = 0; i < 20; i++) {
		const day = addDays(start, i);
		if (i % 2) changeEntry(db, id, ids.habit, day, () => 1);
		setMood(db, id, day, {
			value: i % 2 ? 8 : 4,
			note: 'A private line',
			feelings: ['Dreamy'],
			tags: i % 2 ? ['Riverside'] : []
		});
	}
	changeEntry(db, id, ids.budget, '2026-07-20', () => 3);
	setWeeklyChange(db, id, '2026-07-20', 'A private change');
	return () => db.close();
});

const readAll = (access: Access, username = 'robin') => {
	const key = keyOf(username, access);
	return JSON.stringify([
		readTrackers(db, key, today),
		readDay(db, key, '2026-07-20', today),
		readProgress(db, key, month)
	]);
};

/** Words that only belong to one part. */
const words: [keyof Access, RegExp][] = [
	['habits', /Stretch|Guitar|Tune it|habits/],
	['budgets', /Coffees|Snacks|budgets/i],
	['mood', /Dreamy|Riverside|mood/i],
	['notes', /private|note|weeklyChange/]
];

test.each(words)('a key for %s reads nothing else', (part) => {
	const answers = readAll({ ...none, [part]: 'read' });
	for (const [other, pattern] of words) {
		expect(pattern.test(answers), other).toBe(other === part);
	}
	for (const level of ['log', 'change']) {
		expect(readAll({ ...none, [part]: level })).toBe(answers);
	}
});

test('a key for moods gets the feelings and tags to choose from', () => {
	const read = (access: Access) => readTrackers(db, keyOf('robin', access), month.today);
	const { feelings, tags } = read({ ...none, mood: 'read' });
	expect(feelings).toContain('Dreamy');
	expect(tags).toContain('Riverside');
	expect(Object.keys(read({ ...all, mood: 'none' }))).toEqual(['today', 'trackers']);
});

test('differences in mood only name what the key can read', () => {
	const names = (access: Access) =>
		readProgress(db, keyOf('robin', access), month).mood?.differences.map(({ name }) => name);
	expect(names(all)?.sort()).toEqual(['Riverside', 'Stretch']);
	expect(names({ ...all, habits: 'none' })).toEqual(['Riverside']);
	expect(names({ ...all, mood: 'none' })).toBeUndefined();
});

test('a key never reads another person’s data', () => {
	const answers = readAll(all, 'sam');
	for (const word of [/Stretch|Guitar/, /Coffees|Snacks/, /Dreamy|Riverside/, /private/]) {
		expect(answers).not.toMatch(word);
	}
});

test('nothing logged is null, and zero is only for a budget that says so', () => {
	const key = keyOf('robin', all);
	const on = (day: string) =>
		new Map(readDay(db, key, day, today).trackers.map((tracker) => [tracker.id, tracker]));
	expect(on('2026-07-20').get(ids.budget)).toMatchObject({ amount: 3, used: 3, limit: 5 });
	expect(on('2026-07-22').get(ids.budget)).toMatchObject({ amount: null, used: 3 });
	expect(on('2026-07-28').get(ids.budget)).toMatchObject({ amount: null, used: null });
	expect(on('2026-07-28').get(ids.counted)).toMatchObject({ amount: null, used: 0 });
	expect(readDay(db, key, '2026-07-28', today).mood).toBeNull();

	const { budgets, mood } = readProgress(db, key, { ...month, view: 'week' });
	expect(budgets?.find(({ id }) => id === ids.budget)).toMatchObject({
		average: null,
		total: null
	});
	expect(budgets?.find(({ id }) => id === ids.counted)).toMatchObject({ total: 0 });
	expect(mood).toMatchObject({ average: { value: null }, checkedIn: { value: null } });

	// Zero that someone logged is a real zero.
	changeEntry(db, key.user.id, ids.budget, '2026-07-28', () => 0);
	expect(on('2026-07-28').get(ids.budget)).toMatchObject({ amount: 0, used: 0 });
	const logged = readProgress(db, key, { ...month, view: 'week' }).budgets;
	expect(logged?.find(({ id }) => id === ids.budget)).toMatchObject({
		average: { used: 0 },
		total: 0
	});
});

test('a note doesn’t say whether there is a mood', () => {
	const key = keyOf('robin', { ...none, notes: 'read' });
	setMood(db, key.user.id, '2026-07-28', { value: 5, note: '', feelings: [], tags: [] });
	const [withMood, without] = ['2026-07-28', '2026-07-29'].map((day) =>
		readDay(db, key, day, today)
	);
	expect({ ...withMood, day: '' }).toEqual({ ...without, day: '' });
});

test('a goal that was reached before the period is only a star', () => {
	const key = keyOf('robin', { ...none, habits: 'read' });
	const add = (name: string, ...days: string[]) => {
		const fields = { name, unit: '', rule: 'reach', period: null, dueDay: null } as const;
		const goal = { ...fields, missingIsZero: false, amount: 10 };
		const id = createTracker(db, key.user.id, goal, '2026-06-01');
		for (const day of days) changeEntry(db, key.user.id, id, day, () => 10 / days.length);
	};
	// The one from above would take the room of these.
	db.exec(`DELETE FROM tracker WHERE rule = 'reach'`);
	add('Before', '2026-06-20', '2026-06-30');
	add('First day', '2026-06-20', '2026-07-01');
	add('Inside', '2026-07-15');
	const goals = (day: string) =>
		readProgress(db, key, { ...month, day }).goals?.map(({ name }) => name);
	expect(goals(today)).toEqual(['First day', 'Inside']);
	// In June, the first one was reached in the same month and the others weren't yet.
	expect(goals('2026-06-30')).toEqual(['Before', 'First day', 'Inside']);
});

test('a goal says when it fell, also on an earlier day after it was rebuilt', () => {
	const key = keyOf('robin', { ...none, habits: 'read' });
	const { id: userId } = key.user;
	const goal = createTracker(
		db,
		userId,
		{
			...{ name: 'Trip', unit: '', rule: 'reach', period: null, missingIsZero: false },
			...{ dueDay: '2026-07-10', steps: ['Book'] }
		},
		'2026-07-01'
	);
	const fellOn = (day: string) =>
		readDay(db, key, day, today).trackers.find(({ id }) => id === goal);
	expect(fellOn('2026-07-17')).toMatchObject({ fellOn: null });
	expect(fellOn('2026-07-18')).toMatchObject({ fellOn: '2026-07-18' });
	const { goals } = readProgress(db, key, month);
	expect(goals?.find(({ id }) => id === goal)).toMatchObject({ fellOn: '2026-07-18' });
	const inList = () => readTrackers(db, key, today).trackers.find(({ id }) => id === goal);
	expect(inList()).toMatchObject({ fellOn: '2026-07-18', steps: [{ dueDay: '2026-07-10' }] });

	rebuildGoal(db, userId, goal, '2026-08-31', today);
	expect(inList()).toMatchObject({ fellOn: null, steps: [{ dueDay: '2026-08-31' }] });
	expect(fellOn('2026-07-20')).toMatchObject({ fellOn: '2026-07-18' });
});
