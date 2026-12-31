import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { changeEntry, changeStep, listEntries, setGoalTotal, undoEntry } from './entry.ts';
import { openDatabase } from './open.ts';
import { archiveTracker, createTracker, getTracker } from './tracker.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
const monday = '2026-07-06';
const tuesday = '2026-07-07';
let db: DatabaseSync;
let water: number;
let run: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	const common = { unit: '', dueDay: null, missingIsZero: false };
	water = createTracker(
		db,
		robin,
		{ ...common, name: 'Drink water', rule: 'at_least', period: 'day', amount: 8 },
		monday
	);
	run = createTracker(
		db,
		robin,
		{ ...common, name: 'Run', rule: 'reach', period: null, steps: ['Run 2K'] },
		monday
	);
	return () => db.close();
});

const entries = (user = robin) => listEntries(db, user, '2026-12-31');

test('a day’s total is added to, replaced and removed', () => {
	const change = (to: (before: number | null) => number | null) =>
		changeEntry(db, robin, water, monday, to);
	expect(change((before) => (before ?? 0) + 3)).toMatchObject({ before: null, after: 3 });
	expect(change((before) => (before ?? 0) + 2)).toMatchObject({ before: 3, after: 5 });
	expect(change(() => 0)).toMatchObject({ before: 5, after: 0 });
	expect(entries()).toEqual(new Map([[water, new Map([[monday, 0]])]]));
	expect(change(() => null)).toMatchObject({ before: 0, after: null });
	expect(entries()).toEqual(new Map());
});

test.each([null, 0, 0.1 + 0.2, 5])('undo puts %j back exactly', (before) => {
	changeEntry(db, robin, water, monday, () => before);
	const original = entries();
	const added = changeEntry(db, robin, water, monday, () => 8)!;
	expect(undoEntry(db, robin, added)).toBe(true);
	expect(entries()).toEqual(original);

	const removed = changeEntry(db, robin, water, monday, () => null)!;
	expect(undoEntry(db, robin, removed)).toBe(true);
	expect(entries()).toEqual(original);
});

test('undo doesn’t overwrite a later change', () => {
	const first = changeEntry(db, robin, water, monday, () => 1)!;
	changeEntry(db, robin, water, monday, () => 2);
	expect(undoEntry(db, robin, first)).toBe(false);
	expect(entries().get(water)?.get(monday)).toBe(2);
});

test('nothing can be logged before a tracker’s start or once it’s archived', () => {
	archiveTracker(db, robin, water, tuesday);
	expect(changeEntry(db, robin, water, '2026-07-05', () => 1)).toBeUndefined();
	expect(changeEntry(db, robin, water, tuesday, () => 1)).toBeUndefined();
	expect(changeEntry(db, robin, water, monday, () => 1)).toBeDefined();
	// A goal with steps has no amounts at all.
	expect(changeEntry(db, robin, run, monday, () => 1)).toBeUndefined();
});

test('a step is finished once, and undone only if nothing changed since', () => {
	const step = getTracker(db, robin, run)!.steps[0].id;
	const finished = () => getTracker(db, robin, run)!.steps[0].finishedDay;
	expect(changeStep(db, robin, step, null, '2026-07-05')).toBe(false);
	expect(changeStep(db, robin, step, null, tuesday)).toBe(true);
	expect(changeStep(db, robin, step, null, monday)).toBe(false);
	expect(finished()).toBe(tuesday);
	expect(changeStep(db, robin, step, tuesday, null)).toBe(true);
	expect(finished()).toBeNull();
});

test('another person can’t see, change or undo anything', () => {
	const change = changeEntry(db, robin, water, monday, () => 3)!;
	const step = getTracker(db, robin, run)!.steps[0].id;
	expect(entries(sam)).toEqual(new Map());
	expect(changeEntry(db, sam, water, monday, () => 9)).toBeUndefined();
	expect(undoEntry(db, sam, change)).toBe(false);
	expect(changeStep(db, sam, step, null, monday)).toBe(false);
	expect(entries().get(water)?.get(monday)).toBe(3);
	expect(getTracker(db, robin, run)!.steps[0].finishedDay).toBeNull();
});

test('undo can’t change a tracker after it’s archived', () => {
	const change = changeEntry(db, robin, water, tuesday, () => 3)!;
	archiveTracker(db, robin, water, tuesday);
	expect(undoEntry(db, robin, change)).toBe(false);
	expect(entries().get(water)?.get(tuesday)).toBe(3);
});

test.each([NaN, Infinity, -1])('%d can’t be a total', (amount) => {
	changeEntry(db, robin, water, monday, () => 2);
	expect(() => changeEntry(db, robin, water, monday, () => amount)).toThrow("can't be a total");
	expect(entries().get(water)?.get(monday)).toBe(2);
});

test('steps can’t change once their goal is archived', () => {
	const { id } = getTracker(db, robin, run)!.steps[0];
	expect(changeStep(db, robin, id, null, tuesday)).toBe(true);
	archiveTracker(db, robin, run, tuesday);
	expect(changeStep(db, robin, id, tuesday, null)).toBe(false);
	expect(changeStep(db, robin, id, null, tuesday)).toBe(false);
	expect(getTracker(db, robin, run)!.steps[0].finishedDay).toBe(tuesday);
});

test('a new total of a goal stores the difference for that day', () => {
	const bike = createTracker(
		db,
		robin,
		{
			...{ name: 'Bike', unit: '$', rule: 'reach', period: null, dueDay: null },
			...{ missingIsZero: false, amount: 900 }
		},
		monday
	);
	const save = (total: number, day = tuesday, user = robin) =>
		setGoalTotal(db, user, bike, day, () => total);
	expect(save(300.1, monday)).toMatchObject({ before: null, after: 300.1 });
	expect(save(450.3)).toMatchObject({ before: null, after: 150.2 });
	expect(save(500.3)).toMatchObject({ before: 150.2, after: 200.2 });
	// Something was taken out.
	const lower = save(250)!;
	expect(lower).toMatchObject({ before: 200.2, after: -50.1 });
	expect(undoEntry(db, robin, lower)).toBe(true);
	expect(entries().get(bike)!.get(tuesday)).toBe(200.2);
	expect(save(500.3)).toMatchObject({ before: 200.2, after: 200.2 });
	expect(save(300.1)).toMatchObject({ after: null });
	expect(save(300.1)).toMatchObject({ before: null, after: null });

	expect(save(1, tuesday, sam)).toBeUndefined();
	for (const other of [water, run]) {
		expect(setGoalTotal(db, robin, other, tuesday, () => 1)).toBeUndefined();
		expect(setGoalTotal(db, robin, other, tuesday, () => 0)).toBeUndefined();
	}
});

test('only a goal can have less than nothing on a day', () => {
	expect(() => changeEntry(db, robin, water, monday, () => -1)).toThrow("-1 can't be a total.");
	const change = changeEntry(db, robin, water, monday, () => 1)!;
	expect(undoEntry(db, robin, { ...change, before: -1 })).toBe(false);
	expect(entries().get(water)!.get(monday)).toBe(1);
});
