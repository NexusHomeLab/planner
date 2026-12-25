import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { migrations } from './migrations.ts';
import { firstMoodDay, listMoods, listTags, removeMood, setMood, setTags } from './mood.ts';
import { openDatabase } from './open.ts';
import { addUser } from './user.ts';

const robin = 1;
const sam = 2;
const monday = '2026-07-06';
const tuesday = '2026-07-07';
const firstTags = ['Slept well', 'Outside', 'Family', 'Work', 'Tired', 'Stressful'];
let db: DatabaseSync;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	return () => db.close();
});

const july = (user = robin) => Object.fromEntries(listMoods(db, user, '2026-07-01', '2026-07-31'));

test('a day has one mood, which can be changed and removed', () => {
	setMood(db, robin, monday, { value: 2, tags: ['Work', 'Tired', 'Work'], note: 'Long day' });
	expect(july()).toEqual({ [monday]: { value: 2, tags: ['Tired', 'Work'], note: 'Long day' } });

	setMood(db, robin, monday, { value: 4, tags: ['Family'], note: '' });
	expect(july()).toEqual({ [monday]: { value: 4, tags: ['Family'], note: '' } });

	removeMood(db, robin, monday);
	expect(july()).toEqual({});
	expect(db.prepare('SELECT * FROM mood_tag').all()).toEqual([]);
});

test('the first day with a mood is the person’s own', () => {
	setMood(db, sam, monday, { value: 3, tags: [], note: '' });
	expect(firstMoodDay(db, robin)).toBeUndefined();
	setMood(db, robin, '2026-07-08', { value: 3, tags: [], note: '' });
	setMood(db, robin, tuesday, { value: 3, tags: [], note: '' });
	expect(firstMoodDay(db, robin)).toBe(tuesday);
});

test('days without a mood are missing, not low', () => {
	setMood(db, robin, tuesday, { value: 1, tags: [], note: '' });
	expect(Object.keys(july())).toEqual([tuesday]);
	expect(listMoods(db, robin, monday, monday).size).toBe(0);
});

test('a mood that can’t be saved leaves the old one', () => {
	const old = { value: 3, tags: ['Work'], note: 'Fine' };
	setMood(db, robin, monday, old);
	expect(() => setMood(db, robin, monday, { value: 11, tags: [], note: '' })).toThrow();
	expect(july()).toEqual({ [monday]: old });
});

test('tags can be edited, and past days keep theirs', () => {
	expect(listTags(db, robin)).toEqual(firstTags);
	setMood(db, robin, monday, { value: 3, tags: ['Work'], note: '' });
	setTags(db, robin, ['Garden', 'Family']);
	expect(listTags(db, robin)).toEqual(['Garden', 'Family']);
	expect(july()[monday].tags).toEqual(['Work']);

	expect(() => setTags(db, robin, ['Same', 'same'])).toThrow();
	expect(listTags(db, robin)).toEqual(['Garden', 'Family']);
	setTags(db, robin, []);
	expect(listTags(db, robin)).toEqual([]);
});

test('nobody sees or changes another person’s moods and tags', () => {
	setMood(db, robin, monday, { value: 5, tags: ['Family'], note: 'Private' });
	expect(july(sam)).toEqual({});
	removeMood(db, sam, monday);
	setMood(db, sam, monday, { value: 1, tags: [], note: '' });
	setTags(db, sam, ['Mine']);
	expect(july()).toEqual({ [monday]: { value: 5, tags: ['Family'], note: 'Private' } });
	expect(listTags(db, robin)).toEqual(firstTags);
});

test('people added before tags existed get the same ones to start with', () => {
	using old = openDatabase(':memory:', migrations.slice(0, 1));
	old.exec(`INSERT INTO user (username, password_hash, time_zone) VALUES ('robin', 'x', 'UTC')`);
	old.exec(migrations[1]);
	expect(listTags(old, robin)).toEqual(firstTags);
});

test('moods from 1 to 5 are dropped, and everything else stays', () => {
	using old = openDatabase(':memory:', migrations.slice(0, 2));
	old.exec(`
		INSERT INTO user (username, password_hash, time_zone) VALUES ('robin', 'x', 'UTC');
		INSERT INTO tag VALUES (1, 0, 'Garden');
		INSERT INTO tracker (user_id, name, unit, rule, period, start_day)
			VALUES (1, 'Read', '', 'at_least', 'day', '2026-07-06');
		INSERT INTO entry VALUES (1, '2026-07-06', 1);
		INSERT INTO mood VALUES (1, '2026-07-06', 5, 'Old');
		INSERT INTO mood_tag VALUES (1, '2026-07-06', 'Garden');
	`);
	old.exec(migrations[2]);
	expect(listMoods(old, robin, monday, monday).size).toBe(0);
	expect(listTags(old, robin)).toEqual(['Garden']);
	expect(old.prepare('SELECT count(*) AS n FROM entry').get()).toEqual({ n: 1 });
	setMood(old, robin, monday, { value: 10, tags: ['Garden'], note: '' });
	expect(listMoods(old, robin, monday, monday).get(monday)?.value).toBe(10);
});
