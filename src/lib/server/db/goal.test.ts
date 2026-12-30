import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { fellDay } from '#lib/goal.ts';
import { changeStep } from './entry.ts';
import { listRebuilds, rebuildGoal } from './goal.ts';
import { openDatabase } from './open.ts';
import { createTracker, getTracker } from './tracker.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
let db: DatabaseSync;
let trip: number;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	trip = createTracker(
		db,
		robin,
		{
			...{ name: 'Trip', unit: '', rule: 'reach', period: null, missingIsZero: false },
			...{ dueDay: '2026-07-16', steps: ['Dates', 'Train', 'Pack'] }
		},
		'2026-07-06'
	);
	changeStep(db, robin, goal().steps[0].id, null, '2026-07-08');
	return () => db.close();
});

const goal = () => getTracker(db, robin, trip)!;
/** The train was due on 13 July, so it falls on the 21st. */
const today = '2026-07-22';

test('a rebuilt goal has new dates, and keeps what was done and that it had fallen', () => {
	expect(fellDay(goal(), today)).toBe('2026-07-21');
	expect(rebuildGoal(db, robin, trip, '2026-08-01', today)).toBe(true);
	expect(goal().dueDay).toBe('2026-08-01');
	expect(goal().steps.map(({ dueDay, finishedDay }) => [dueDay, finishedDay])).toEqual([
		['2026-07-09', '2026-07-08'],
		['2026-07-27', null],
		['2026-08-01', null]
	]);
	const rebuilds = listRebuilds(db, robin).get(trip);
	const days = ['2026-07-20', '2026-07-21', '2026-07-22', '2026-08-04'];
	expect(days.map((day) => fellDay(goal(), day, rebuilds))).toEqual([
		...[null, '2026-07-21', null, '2026-08-04']
	]);
	expect(listRebuilds(db, sam)).toEqual(new Map());
});

test('only a fallen goal can be rebuilt, by the person whose it is', () => {
	const before = goal();
	expect(rebuildGoal(db, sam, trip, '2026-08-01', today)).toBe(false);
	expect(() => rebuildGoal(db, robin, trip, '2026-08-01', '2026-07-20')).toThrow('already');
	expect(() => rebuildGoal(db, robin, trip, '2026-07-21', today)).toThrow('hasn’t passed');
	expect(goal()).toEqual(before);
	expect(listRebuilds(db, robin)).toEqual(new Map());
});

test('a step that was done too late doesn’t make a rebuilt goal fall again', () => {
	changeStep(db, robin, goal().steps[1].id, null, today);
	expect(fellDay(goal(), today)).toBe('2026-07-21');
	rebuildGoal(db, robin, trip, '2026-08-01', today);
	expect(goal().steps.map(({ dueDay }) => dueDay)).toEqual([
		...['2026-07-09', '2026-07-22', '2026-08-01']
	]);
	const rebuilds = listRebuilds(db, robin).get(trip);
	const days = ['2026-07-20', '2026-07-21', '2026-07-22', '2026-08-08'];
	expect(days.map((day) => fellDay(goal(), day, rebuilds))).toEqual([
		...[null, '2026-07-21', null, null]
	]);
	expect(() => rebuildGoal(db, robin, trip, '2026-08-01', today)).toThrow('already');
});
