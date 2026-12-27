import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { addActivity, listActivity, removeOldActivity, type Activity } from './activity.ts';
import { createKey, listKeys, revokeKey } from './api-key.ts';
import { openDatabase } from './open.ts';
import { addUser, findLogin } from './user.ts';

let db: DatabaseSync;
let robin: number;
let sam: number;
const entry: Activity = {
	...{ keyName: 'Phone', action: 'log_amount', outcome: 'change', about: 'Water' },
	...{ day: '2026-07-01', changes: [{ field: 'amount', before: null, after: '5 glasses' }] }
};

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	robin = findLogin(db, 'robin')!.id;
	sam = findLogin(db, 'sam')!.id;
	return () => db.close();
});

test('entries are listed as they were added, newest first, and only to their owner', () => {
	const now = new Date('2026-07-01T12:00:00Z');
	addActivity(db, robin, entry, now);
	addActivity(db, sam, { ...entry, keyName: 'Laptop' }, now);
	addActivity(db, robin, { keyName: 'Phone', action: 'read_day', outcome: 'read' }, now);
	expect(listActivity(db, robin)).toEqual([
		{ id: 3, time: now.getTime(), keyName: 'Phone', action: 'read_day', outcome: 'read' },
		{ id: 1, time: now.getTime(), ...entry }
	]);
	expect(listActivity(db, sam)).toMatchObject([{ keyName: 'Laptop' }]);

	const ids = (options: Parameters<typeof listActivity>[2]) =>
		listActivity(db, robin, options).map(({ id }) => id);
	expect(ids({ reads: false })).toEqual([1]);
	expect(ids({ limit: 1 })).toEqual([3]);
	expect(ids({ before: 3 })).toEqual([1]);
	expect(ids({ before: 1 })).toEqual([]);
});

test('entries stay without the key, for 90 days, and go with the person', () => {
	createKey(db, robin, 'Phone', { habits: 'log', budgets: 'none', mood: 'none', notes: 'none' });
	addActivity(db, robin, entry, new Date('2026-07-01T12:00:00Z'));
	addActivity(db, robin, { ...entry, day: '2026-07-02' }, new Date('2026-07-02T12:00:00Z'));
	revokeKey(db, robin, listKeys(db, robin)[0].id);
	const days = () => listActivity(db, robin).map(({ day }) => day);

	removeOldActivity(db, new Date('2026-09-29T12:00:00Z'));
	expect(days()).toEqual(['2026-07-02', '2026-07-01']);
	removeOldActivity(db, new Date('2026-09-29T12:00:01Z'));
	expect(days()).toEqual(['2026-07-02']);

	db.prepare('DELETE FROM user WHERE id = ?').run(robin);
	expect(days()).toEqual([]);
});
