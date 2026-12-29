import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { recorded } from './activity.ts';
import { logMood, type Sent } from './api-log.ts';
import { deleteMood } from './api-mood.ts';
import { listActivity } from './db/activity.ts';
import { listMoods, setMood } from './db/mood.ts';
import { openDatabase } from './db/open.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let userId: number;
const all: Access = { habits: 'none', budgets: 'none', mood: 'delete', notes: 'delete' };
const [yesterday, today] = ['2026-07-09', '2026-07-10'];
const mood = { value: 3, feelings: ['Calm'], tags: ['Work'], note: 'Private' };

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	userId = findLogin(db, 'robin')!.id;
	for (const day of [yesterday, today]) setMood(db, userId, day, mood);
	return () => db.close();
});

const key = (access: Access) => ({
	...{ user: { id: userId, username: 'robin', timeZone: 'UTC' }, name: 'Test', access, today }
});
const remove = (sent: Sent, access = all) =>
	recorded(db, key(access), 'delete_mood', sent, deleteMood);
const refused = (status: number, message: string) =>
	expect.objectContaining({
		body: { status, message: expect.stringContaining(message) as string }
	}) as Error;
const days = () => [...listMoods(db, userId, '2000-01-01', today).keys()];
const record = () => JSON.stringify(db.prepare('SELECT * FROM activity').all());

test('a day’s mood is deleted, recorded without its note, and can be put back', () => {
	const answer = remove({ day: yesterday });
	expect(answer).toEqual({ day: yesterday, before: mood, after: null });
	expect(days()).toEqual([today]);
	expect(listActivity(db, userId)[0]).toMatchObject({
		...{ action: 'delete_mood', outcome: 'change', day: yesterday },
		changes: [
			{ field: 'value', before: '3', after: null },
			{ field: 'feelings', before: 'Calm', after: null },
			{ field: 'tags', before: 'Work', after: null }
		]
	});
	expect(record()).not.toContain('Private');

	recorded(db, key(all), 'log_mood', { day: yesterday, ...answer.before }, logMood);
	expect(listMoods(db, userId, yesterday, yesterday).get(yesterday)).toEqual(mood);
});

test('a day has to be sent and to have a mood', () => {
	expect(() => remove({})).toThrow(refused(400, 'Send the “day”'));
	expect(() => remove({ day: '2026-07-11' })).toThrow(refused(400, 'real day'));
	expect(() => remove({ day: '2026-07-01' })).toThrow(refused(404, 'no mood'));
	expect(() => remove({ day: today, note: 'Private' })).toThrow(refused(400, 'no field “note”'));
	expect(days()).toEqual([yesterday, today]);
	expect(listActivity(db, userId).map(({ outcome }) => outcome)).toEqual(Array(4).fill('refused'));
	expect(record()).not.toContain('Private');
});

test('it needs the right to delete moods and to log notes, whether or not there is a note', () => {
	setMood(db, userId, yesterday, { ...mood, note: '' });
	for (const access of [
		{ ...all, mood: 'change' },
		{ ...all, notes: 'read' },
		{ ...all, notes: 'none' }
	] as Access[]) {
		// The last day has no mood at all, and the answer doesn't say so.
		for (const day of [yesterday, today, '2026-07-01']) {
			expect(() => remove({ day }, access)).toThrow(refused(403, 'This key can’t delete moods.'));
		}
	}
	expect(days()).toEqual([yesterday, today]);
	remove({ day: today }, { ...all, notes: 'log' });
	expect(days()).toEqual([yesterday]);
});
