import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { migrations } from './migrations.ts';
import {
	changeLabels,
	firstMoodDay,
	listChoices,
	listLabels,
	listMoods,
	removeMood,
	setMood
} from './mood.ts';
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

const names = (user = robin, kind: 'feeling' | 'tag' = 'tag', from = db) =>
	listLabels(from, user, kind).map(({ name }) => name);
const idOf = (name: string) => listLabels(db, robin, 'tag').find((tag) => tag.name === name)!.id;
const july = (user = robin) => Object.fromEntries(listMoods(db, user, '2026-07-01', '2026-07-31'));

test('a day has one mood, which can be changed and removed', () => {
	setMood(db, robin, monday, {
		value: 2,
		feelings: [],
		tags: ['Work', 'Tired', 'Work'],
		note: 'Long day'
	});
	expect(july()).toEqual({
		[monday]: { value: 2, feelings: [], tags: ['Work', 'Tired'], note: 'Long day' }
	});

	setMood(db, robin, monday, { value: 4, feelings: [], tags: ['Family'], note: '' });
	expect(july()).toEqual({ [monday]: { value: 4, feelings: [], tags: ['Family'], note: '' } });

	removeMood(db, robin, monday);
	expect(july()).toEqual({});
	expect(db.prepare('SELECT * FROM mood_label').all()).toEqual([]);
});

test('the first day with a mood is the person’s own', () => {
	setMood(db, sam, monday, { value: 3, feelings: [], tags: [], note: '' });
	expect(firstMoodDay(db, robin)).toBeUndefined();
	setMood(db, robin, '2026-07-08', { value: 3, feelings: [], tags: [], note: '' });
	setMood(db, robin, tuesday, { value: 3, feelings: [], tags: [], note: '' });
	expect(firstMoodDay(db, robin)).toBe(tuesday);
});

test('days without a mood are missing, not low', () => {
	setMood(db, robin, tuesday, { value: 1, feelings: [], tags: [], note: '' });
	expect(Object.keys(july())).toEqual([tuesday]);
	expect(listMoods(db, robin, monday, monday).size).toBe(0);
});

test('a mood that can’t be saved leaves the old one', () => {
	const old = { value: 3, feelings: [], tags: ['Work'], note: 'Fine' };
	setMood(db, robin, monday, old);
	expect(() =>
		setMood(db, robin, monday, { value: 11, feelings: [], tags: [], note: '' })
	).toThrow();
	expect(july()).toEqual({ [monday]: old });
});

test('a new name shows on past days, and two tags can swap names', () => {
	setMood(db, robin, monday, { value: 3, feelings: ['Anxious'], tags: ['Work'], note: '' });
	const swapped = new Map([
		[idOf('Work'), 'family'],
		[idOf('Family'), 'Work']
	]);
	expect(changeLabels(db, robin, 'tag', { names: swapped, added: [] })).toBeUndefined();
	expect(names()).toEqual(['Slept well', 'Outside', 'Work', 'family', 'Tired', 'Stressful']);
	expect(july()[monday]).toMatchObject({ feelings: ['Anxious'], tags: ['family'] });
});

test('a feeling and a tag can have the same name, and are changed separately', () => {
	setMood(db, robin, monday, { value: 3, feelings: ['Sad'], tags: ['Tired'], note: '' });
	const sad = listLabels(db, robin, 'feeling').find(({ name }) => name === 'Sad')!.id;
	changeLabels(db, robin, 'feeling', { names: new Map([[sad, 'Tired']]), added: [] });
	expect(july()[monday]).toMatchObject({ feelings: ['Tired'], tags: ['Tired'] });
	expect(names()).toEqual(firstTags);
});

test('a removed tag stays on past days, and comes back when it’s added again', () => {
	setMood(db, robin, monday, { value: 3, feelings: [], tags: ['Work'], note: '' });
	changeLabels(db, robin, 'tag', { names: new Map([[idOf('Work'), '']]), added: ['Garden'] });
	expect(names()).toEqual(['Slept well', 'Outside', 'Family', 'Tired', 'Stressful', 'Garden']);
	expect(july()[monday].tags).toEqual(['Work']);

	// Another tag can't take its name, and then nothing is saved.
	const taken = new Map([
		[idOf('Tired'), ''],
		[idOf('Garden'), 'work']
	]);
	expect(changeLabels(db, robin, 'tag', { names: taken, added: [] })).toBe('work');
	expect(names()).toContain('Tired');

	// Nor the name of one that's removed at the same time.
	const removedNow = new Map([
		[idOf('Tired'), ''],
		[idOf('Garden'), 'Tired']
	]);
	expect(changeLabels(db, robin, 'tag', { names: removedNow, added: [] })).toBe('Tired');
	expect(names()).toContain('Garden');

	changeLabels(db, robin, 'tag', { names: new Map(), added: ['Work'] });
	expect(names().at(-1)).toBe('Work');
	expect(july()[monday].tags).toEqual(['Work']);
});

test('adding a name in other letters brings the old one back and makes no double', () => {
	changeLabels(db, robin, 'tag', { names: new Map(), added: ['Été'] });
	const id = idOf('Été');
	setMood(db, robin, monday, { value: 3, feelings: [], tags: ['Été'], note: '' });
	changeLabels(db, robin, 'tag', { names: new Map([[id, '']]), added: [] });
	changeLabels(db, robin, 'tag', { names: new Map(), added: ['été'] });
	expect(idOf('été')).toBe(id);
	expect(july()[monday].tags).toEqual(['été']);
});

test('adding a name that’s still on the list changes nothing', () => {
	changeLabels(db, robin, 'tag', { names: new Map(), added: ['Été', 'Garden'] });
	const before = names();
	changeLabels(db, robin, 'tag', { names: new Map(), added: ['été', 'work', 'Outside'] });
	expect(names()).toEqual(before);
});

test('a day offers the list and what it already has', () => {
	setMood(db, robin, monday, { value: 3, feelings: ['Sad'], tags: ['Work'], note: '' });
	setMood(db, sam, monday, { value: 3, feelings: [], tags: ['Family'], note: '' });
	changeLabels(db, robin, 'tag', { names: new Map([[idOf('Work'), '']]), added: [] });
	const choices = (day: string) =>
		listChoices(db, robin, 'tag', day).map(({ name, listed, chosen }) => [name, listed, chosen]);
	const rest = ['Slept well', 'Outside', 'Family', 'Tired', 'Stressful'];
	expect(choices(tuesday)).toEqual(rest.map((name) => [name, true, false]));
	expect(choices(monday)).toEqual([...choices(tuesday), ['Work', false, true]]);
});

test('nobody sees or changes another person’s moods and tags', () => {
	setMood(db, robin, monday, { value: 5, feelings: [], tags: ['Family'], note: 'Private' });
	expect(july(sam)).toEqual({});
	removeMood(db, sam, monday);
	setMood(db, sam, monday, { value: 1, feelings: [], tags: [], note: '' });
	changeLabels(db, sam, 'tag', { names: new Map([[idOf('Work'), 'Mine']]), added: ['Mine'] });
	expect(july()).toEqual({
		[monday]: { value: 5, feelings: [], tags: ['Family'], note: 'Private' }
	});
	expect(names()).toEqual(firstTags);
	expect(names(sam)).toEqual([...firstTags, 'Mine']);
	expect(() =>
		db.exec(`INSERT INTO mood_label VALUES (${sam}, '${monday}', ${idOf('Work')})`)
	).toThrow('FOREIGN KEY');
});

test('people added before there were lists get the same ones to start with', () => {
	using old = openDatabase(':memory:', migrations.slice(0, 1));
	old.exec(`INSERT INTO user (username, password_hash, time_zone) VALUES ('robin', 'x', 'UTC')`);
	for (const step of migrations.slice(1)) old.exec(step);
	expect(names(robin, 'tag', old)).toEqual(firstTags);
	expect(names(robin, 'feeling', old)).toEqual(names(robin, 'feeling'));
	expect(names(robin, 'feeling')).toHaveLength(12);
});

test('moods from 1 to 5 are dropped, and everything else stays', () => {
	using old = openDatabase(':memory:', migrations.slice(0, 2));
	old.exec(`
		INSERT INTO user (username, password_hash, time_zone) VALUES ('robin', 'x', 'UTC');
		INSERT INTO tag VALUES (1, 0, 'Garden');
		INSERT INTO tracker (user_id, name, unit, rule, period, start_day)
			VALUES (1, 'Read', '', 'at_least', 'day', '2026-07-06');
		INSERT INTO entry (tracker_id, day, amount) VALUES (1, '2026-07-06', 1);
		INSERT INTO mood VALUES (1, '2026-07-06', 5, 'Old');
		INSERT INTO mood_tag VALUES (1, '2026-07-06', 'Garden');
	`);
	old.exec(migrations[2]);
	old.exec(`
		INSERT INTO mood VALUES (1, '${tuesday}', 9, '');
		INSERT INTO mood_tag VALUES (1, '${tuesday}', 'Garden'), (1, '${tuesday}', 'garden'),
			(1, '${tuesday}', 'Off the list');
	`);
	old.exec(migrations[3]);
	expect(listMoods(old, robin, tuesday, tuesday).get(tuesday)).toEqual({
		value: 9,
		feelings: [],
		tags: ['Garden', 'Off the list'],
		note: ''
	});
	expect(listMoods(old, robin, monday, monday).size).toBe(0);
	expect(names(robin, 'tag', old)).toEqual(['Garden']);
	expect(old.prepare('SELECT count(*) AS n FROM entry').get()).toEqual({ n: 1 });
	setMood(old, robin, monday, { value: 10, feelings: [], tags: ['Garden'], note: '' });
	expect(listMoods(old, robin, monday, monday).get(monday)?.value).toBe(10);
});
