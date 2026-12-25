import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { addEvent, listEvents, removeEvent } from './event.ts';
import { openDatabase } from './open.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
let db: DatabaseSync;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	return () => db.close();
});

test('events are listed by day and time, and only from the days asked for', () => {
	const add = (day: string, time: string | null, title: string) =>
		addEvent(db, robin, { day, time, title });
	add('2026-07-07', '18:30', 'Dinner');
	add('2026-07-07', '09:00', 'Dentist');
	add('2026-07-07', null, 'Holiday');
	add('2026-07-06', '23:59', 'Late');
	add('2026-07-08', null, 'Too late');
	add('2026-07-05', null, 'Too early');
	const listed = listEvents(db, robin, '2026-07-06', '2026-07-07');
	expect(listed.map(({ title }) => title)).toEqual(['Late', 'Holiday', 'Dentist', 'Dinner']);
	expect(listed[2]).toMatchObject({ day: '2026-07-07', time: '09:00' });
});

test('nobody sees or removes another person’s events', () => {
	const day = '2026-07-06';
	addEvent(db, robin, { day, time: null, title: 'Private' });
	const [event] = listEvents(db, robin, day, day);
	expect(listEvents(db, sam, day, day)).toEqual([]);
	expect(removeEvent(db, sam, event.id)).toBe(false);
	expect(listEvents(db, robin, day, day)).toHaveLength(1);
	expect(removeEvent(db, robin, event.id)).toBe(true);
	expect(removeEvent(db, robin, event.id)).toBe(false);
});
