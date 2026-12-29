import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { recorded } from './activity.ts';
import { logMood, type Sent } from './api-log.ts';
import { changeWeek, deleteMood, editLabels } from './api-mood.ts';
import { listActivity } from './db/activity.ts';
import { listLabels, listMoods, setMood } from './db/mood.ts';
import { openDatabase } from './db/open.ts';
import { addUser, findLogin } from './db/user.ts';
import { getWeeklyChange, setWeeklyChange } from './db/weekly-change.ts';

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

const edit = (sent: Sent, access = all) =>
	recorded(db, key(access), 'edit_labels', sent, editLabels);
const tags = () => listLabels(db, userId, 'tag').map(({ name }) => name);

test('tags are added, renamed and taken off the list, and past days keep them', () => {
	const old = tags();
	const others = old.filter((name) => name !== 'Work' && name !== old[0]);
	const sent = { add: ['Two  words'], rename: [{ from: old[0].toUpperCase(), to: 'New' }] };
	const answer = edit({ kind: 'tag', ...sent, remove: ['work'] });
	const now = tags();
	expect(answer).toEqual({ kind: 'tag', before: { tags: old }, after: { tags: now } });
	expect([...now].sort()).toEqual([...others, 'New', 'Two words'].sort());
	expect(listMoods(db, userId, today, today).get(today)?.tags).toEqual(['Work']);
	expect(listActivity(db, userId)[0]).toMatchObject({
		...{ action: 'edit_labels', outcome: 'change' },
		changes: [{ field: 'tags', before: old.join(', '), after: now.join(', ') }]
	});

	edit({ kind: 'tag', add: ['Work'] });
	expect(tags()).toEqual([...now, 'Work']);
});

test('feelings have their own list', () => {
	const old = tags();
	expect(edit({ kind: 'feeling', remove: ['Calm'] }).after.feelings).not.toContain('Calm');
	expect(tags()).toEqual(old);
	// Its old name can't be taken by another one, as on the page.
	const rename = [{ from: 'Sad', to: 'Calm' }];
	expect(() => edit({ kind: 'feeling', rename })).toThrow(refused(400, 'Past days already use'));
});

test('what’s wrong with a list is explained, and nothing is saved', () => {
	const old = tags();
	for (const [sent, message] of [
		[{ kind: 'mood' }, 'feeling or tag'],
		[{ kind: 'tag', add: 'Work' }, '“add” is a list'],
		[{ kind: 'tag', add: ['New', ' '] }, 'can’t be empty'],
		[{ kind: 'tag', add: ['x'.repeat(31)] }, 'at most 30 characters'],
		[{ kind: 'tag', add: Array.from({ length: 30 }, (_, i) => `New ${i}`) }, 'at most 30 names'],
		[{ kind: 'tag', remove: ['Nothing'] }, 'no tag “Nothing”'],
		[{ kind: 'tag', rename: [{ from: 'Work', to: '' }] }, 'can’t be empty'],
		[{ kind: 'tag', rename: ['Work'] }, '“rename” is a list'],
		[{ kind: 'tag', rename: [null] }, 'can’t be empty'],
		[{ kind: 'tag', rename: [{ from: 'Work', to: 'A' }], remove: ['Work'] }, 'only once'],
		[{ kind: 'tag', note: 'Private' }, 'no field “note”']
	] as [Sent, string][]) {
		expect(() => edit(sent), message).toThrow(refused(400, message));
	}
	const log = { ...all, mood: 'log' } as const;
	expect(() => edit({ kind: 'tag', remove: ['Work'] }, log)).toThrow(refused(403, 'can’t change'));
	expect(tags()).toEqual(old);
	expect(record()).not.toContain('Private');
});

const week = (sent: Sent, access = all) =>
	recorded(db, key(access), 'set_weekly_change', sent, changeWeek);
const inWeek = (monday: string) => getWeeklyChange(db, userId, monday);

test('the change for the week is set and cleared from this week on, and its text isn’t recorded', () => {
	setWeeklyChange(db, userId, '2026-06-29', 'Private old');
	expect(week({ note: ' Private  new ' }, { ...all, notes: 'change' })).toEqual({
		week: '2026-07-06',
		before: { note: 'Private old' },
		after: { note: 'Private new' }
	});
	expect(listActivity(db, userId)[0]).toMatchObject({ outcome: 'change', note: true, changes: [] });
	expect(week({ note: '' }).after).toEqual({ note: '' });
	expect([inWeek('2026-06-29'), inWeek('2026-07-06')]).toEqual(['Private old', '']);
	expect(record()).not.toContain('Private');
});

test('the change for the week needs the right level and a short text', () => {
	setWeeklyChange(db, userId, '2026-07-06', 'Earlier nights');
	for (const [sent, notes, status, message] of [
		[{ note: 'Private' }, 'log', 403, 'can’t set'],
		[{ note: ' ' }, 'change', 403, 'not clear it'],
		[{}, 'delete', 400, '“note” is a text'],
		[{ note: null }, 'delete', 400, '“note” is a text'],
		[{ note: `Private${'x'.repeat(90)}` }, 'delete', 400, 'at most 90'],
		[{ text: 'Private' }, 'delete', 400, 'no field “text”']
	] as [Sent, Access['notes'], number, string][]) {
		expect(() => week(sent, { ...all, notes }), message).toThrow(refused(status, message));
	}
	expect(inWeek('2026-07-06')).toBe('Earlier nights');
	expect(record()).not.toContain('Private');
});
