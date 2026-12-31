import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { recorded } from './activity.ts';
import { addTracker, editTracker, removeTracker, setArchived } from './api-change.ts';
import type { Sent } from './api-log.ts';
import { listActivity } from './db/activity.ts';
import { changeEntry, changeStep, listEntries } from './db/entry.ts';
import { openDatabase } from './db/open.ts';
import { createTracker, listTrackers } from './db/tracker.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let userId: number;
const all: Access = { habits: 'change', budgets: 'change', mood: 'log', notes: 'log' };
const today = '2026-07-10';

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	userId = findLogin(db, 'robin')!.id;
	return () => db.close();
});

const key = (access: Access) => ({
	...{ user: { id: userId, username: 'robin', timeZone: 'UTC' }, name: 'Test', access, today }
});
const create = (sent: Sent, access = all) =>
	recorded(db, key(access), 'create_tracker', sent, addTracker);
const edit = (sent: Sent, access = all, day = today) =>
	recorded(db, { ...key(access), today: day }, 'edit_tracker', sent, editTracker);
const archive = (sent: Sent, access = all) =>
	recorded(db, key(access), 'archive_tracker', sent, setArchived);
const remove = (sent: Sent, habits: Access['habits'] = 'delete') =>
	recorded(db, key({ ...all, habits }), 'delete_tracker', sent, removeTracker);
const refused = (status: number, message: string) =>
	expect.objectContaining({
		body: { status, message: expect.stringContaining(message) as string }
	}) as Error;

const habit = { kind: 'habit', name: 'Water', unit: 'glasses', period: 'day', target: 8 };
const budget = { kind: 'budget', name: 'Eating out', unit: '$', period: 'month', target: 120.5 };
const goal = { kind: 'goal', name: 'Trip', dueDay: '2026-08-31', steps: ['Book  it', 'Pack'] };

test('a habit, a budget and a goal start today', () => {
	expect(create(habit)).toEqual({
		tracker: 1,
		before: null,
		after: {
			...{ ...habit, id: 1, startDay: today, dueDay: null, archivedDay: null },
			...{ missingIsZero: false, area: '', steps: [], fellOn: null }
		}
	});
	const counted = { ...budget, missingIsZero: true };
	expect(create(counted).after).toMatchObject(counted);
	expect(create({ kind: 'habit', name: 'Run', period: 'week', target: '3' }).after).toMatchObject({
		...{ period: 'week', target: 3, unit: '' }
	});
	expect(create({ kind: 'goal', name: 'Guitar', target: 200, unit: 'h' }).after).toMatchObject({
		...{ period: null, target: 200, unit: 'h', dueDay: null }
	});
	expect(create(goal).after).toMatchObject({
		...{ target: 2, dueDay: '2026-08-31', steps: [{ name: 'Book it' }, { name: 'Pack' }] }
	});
	expect(listTrackers(db, userId)).toHaveLength(5);
});

test('a goal keeps the area that was given on the page', () => {
	create(goal);
	db.exec(`UPDATE tracker SET area = 'Travel'`);
	const { before, after } = edit({ tracker: 1, name: 'Long trip' });
	expect(before).toMatchObject({ name: 'Trip', area: 'Travel' });
	expect(after).toMatchObject({ name: 'Long trip', area: 'Travel' });
});

test.each<[string, Sent]>([
	// The page's own rules.
	['Enter a name', { ...habit, name: ' ' }],
	['up to 30', { ...habit, name: 'x'.repeat(31) }],
	['up to 14', { ...habit, unit: 'x'.repeat(15) }],
	['as a number', { ...habit, target: null }],
	['more than zero', { ...habit, target: 0 }],
	['how often', { ...habit, period: 'month' }],
	['from 1 to 7', { kind: 'habit', name: 'Run', period: 'week', target: 8 }],
	['real day', { ...goal, dueDay: '2026-02-30' }],
	['up to 50 steps', { ...goal, steps: Array(51).fill('x') }],
	// What can't happen on the page.
	['“kind” is', { ...habit, kind: 'constructor' }],
	['no field “everyDay”', { ...habit, everyDay: true }],
	['“steps” doesn’t apply to a daily habit', { ...habit, steps: ['x'] }],
	['“unit” doesn’t apply', { ...habit, period: 'week', target: 3 }],
	['“missingIsZero” doesn’t apply', { ...habit, missingIsZero: true }],
	['“dueDay” doesn’t apply to a budget', { ...budget, dueDay: '2026-08-31' }],
	['“period” doesn’t apply', { ...goal, period: 'week' }],
	['“unit” doesn’t apply to a goal without an amount', { ...goal, unit: '$' }],
	['“name” needs text', { ...habit, name: ['x'] }],
	['“steps” needs text', { ...goal, steps: [{ name: 'x' }] }],
	['list of names', { ...goal, steps: 'x' }],
	['true or false', { ...budget, missingIsZero: 'yes' }]
])('says %s', (message, sent) => {
	expect(() => create(sent)).toThrow(refused(400, message));
	expect(listTrackers(db, userId)).toEqual([]);
	expect(listActivity(db, userId)[0].reason).toContain(message);
});

test('creating needs the level for changes, for budgets or for habits and goals', () => {
	for (const [part, sent] of [
		['budgets', budget],
		['habits', habit],
		['habits', goal]
	] as const) {
		for (const level of ['none', 'read', 'log'] as const) {
			expect(() => create(sent, { ...all, [part]: level })).toThrow(refused(403, sent.kind));
		}
		const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };
		expect(create(sent, { ...none, [part]: 'change' }).before).toBeNull();
	}
});

test('a new tracker is recorded with its values', () => {
	create(goal);
	const [{ about, changes, day }] = listActivity(db, userId);
	expect([about, day]).toEqual(['Trip', undefined]);
	expect(changes).toContainEqual({ field: 'dueDay', before: null, after: '31 August 2026' });
	expect(changes).toContainEqual({ field: 'steps', before: null, after: 'Book it, Pack' });
	create(habit);
	const target = { field: 'target', before: null, after: '8 glasses' };
	expect(listActivity(db, userId)[0].changes).toContainEqual(target);
});

test('what isn’t sent stays, and a new target applies from today', () => {
	const { tracker, after: before } = create({ ...budget, missingIsZero: true });
	const target = edit({ tracker, target: 100 }, all, '2026-07-20');
	expect(target).toEqual({ tracker, before, after: { ...before, target: 100 } });
	expect(listTrackers(db, userId)[0].targets).toEqual([
		{ fromDay: today, amount: 120.5 },
		{ fromDay: '2026-07-20', amount: 100 }
	]);
	expect(listActivity(db, userId)[0].changes?.filter((c) => c.before !== c.after)).toEqual([
		{ field: 'target', before: '$120.50', after: '$100' }
	]);
	const others = { name: 'Restaurants', unit: '€', missingIsZero: false };
	const again = () => edit({ tracker, ...others }, all, '2026-07-20');
	expect(again().after).toEqual({ ...target.after, ...others });
	expect(again().before).toEqual({ ...target.after, ...others });
});

test('a name and unit from the page stay exactly as they were typed', () => {
	const typed = { name: 'Eating  out', unit: 'US  $', missingIsZero: false, dueDay: null };
	const tracker = createTracker(
		db,
		userId,
		{ ...typed, rule: 'under', period: 'day', amount: 5 },
		today
	);
	expect(edit({ tracker, target: 6 }).after).toMatchObject({ ...typed, target: 6 });
});

test('steps are renamed, added and removed, but a finished one stays', () => {
	const { tracker, after } = create(goal);
	const [book, pack] = after.steps;
	changeStep(db, userId, book.id, null, today);
	const steps = [{ id: pack.id, name: 'Pack bags' }, { name: 'Leave' }];
	const edited = edit({ tracker, steps, dueDay: null }).after;
	expect(edited).toMatchObject({ name: 'Trip', dueDay: null, target: 3 });
	expect(edited.steps.map(({ name }) => name)).toEqual(['Book it', 'Pack bags', 'Leave']);
	expect(listActivity(db, userId)[0].changes).toContainEqual({
		...{ field: 'steps', before: 'Pack', after: 'Pack bags, Leave' }
	});
	expect(
		edit({ tracker, steps: [{ id: book.id, name: 'Book train' }] }).after.steps[0]
	).toMatchObject({
		...{ id: book.id, name: 'Book train', finishedDay: today }
	});
	expect(edit({ tracker, steps: [{ id: pack.id, name: '' }] }).after.steps).toHaveLength(2);

	for (const [message, wrong] of [
		['“Book train” is finished', { id: book.id, name: ' ' }],
		['no step with that id', { id: 999, name: 'x' }],
		['no field “finishedDay”', { id: book.id, name: 'x', finishedDay: null }],
		['“name” needs text', { id: edited.steps[2].id }],
		['needs a name', { name: '' }],
		['A step has', 'Leave']
	] as const) {
		expect(() => edit({ tracker, steps: [wrong] }), message).toThrow(refused(400, message));
	}
	const { tracker: other, after: open } = create(goal);
	const all = open.steps.map(({ id }) => ({ id, name: '' }));
	expect(() => edit({ tracker: other, steps: all })).toThrow(refused(400, 'at least one step'));
});

test('a goal can have an amount and steps, also when the amount comes later', () => {
	const both = create({ ...goal, target: 500, unit: '$' });
	expect(both.after).toMatchObject({ reachedBy: 'total', target: 500, unit: '$' });
	expect(both.after.steps.every(({ dueDay }) => dueDay === null)).toBe(true);

	const { tracker, after } = create(goal);
	expect(after).toMatchObject({ reachedBy: 'steps', target: after.steps.length });
	const changed = edit({ tracker, target: 500, unit: '$' });
	expect(changed.after).toMatchObject({ reachedBy: 'total', target: 500, unit: '$' });
	expect(changed.after.steps).toHaveLength(after.steps.length);
});

test('a goal about a number has a start', () => {
	const weight = { kind: 'goal', name: 'Weight', unit: 'lb', start: 190, target: 175 };
	const { tracker, after } = create(weight);
	expect(after).toMatchObject({ reachedBy: 'number', start: 190, target: 175, unit: 'lb' });
	expect(edit({ tracker, target: 170 }).after).toMatchObject({ start: 190, target: 170 });
	expect(edit({ tracker, start: 188 }).after).toMatchObject({ start: 188, target: 170 });
	expect(() => edit({ tracker, target: 188 })).toThrow(refused(400, 'isn’t where it starts'));
	const { tracker: total } = create({ kind: 'goal', name: 'Bike', target: 500 });
	expect(() => edit({ tracker: total, start: 5 })).toThrow(refused(400, 'created with one'));
	expect(() => create({ ...habit, start: 5 })).toThrow(refused(400, '“start” doesn’t apply'));
});

test('changes have the page’s limits, and only fields that apply', () => {
	const ids = [habit, budget, goal].map((sent) => create(sent).tracker);
	const before = listTrackers(db, userId);
	for (const [i, sent, message] of [
		[0, { name: '' }, 'Enter a name'],
		[0, { unit: 'x'.repeat(15) }, 'up to 14'],
		[0, { unit: null }, '“unit” needs text'],
		[0, { target: 0 }, 'more than zero'],
		[0, { target: null }, 'as a number'],
		[0, { everyDay: true }, 'no field “everyDay”'],
		[0, { period: 'week' }, 'no field “period”'],
		[0, { steps: [] }, 'doesn’t apply to a daily habit'],
		[1, { dueDay: '2026-08-31' }, 'doesn’t apply to a budget'],
		[2, { target: null }, 'doesn’t apply to a goal without an amount'],
		[2, { unit: '$' }, 'doesn’t apply to a goal without an amount'],
		[2, { dueDay: 'soon' }, 'real day']
	] as const) {
		expect(() => edit({ tracker: ids[i], ...sent }), message).toThrow(refused(400, message));
	}
	expect(() => archive({ tracker: ids[0] })).toThrow(refused(400, 'true or false'));
	expect(listTrackers(db, userId)).toEqual(before);
});

test('a tracker is archived once and can be brought back', () => {
	const { tracker, after } = create(habit);
	const archived = { ...after, archivedDay: today };
	expect(archive({ tracker, archived: true })).toEqual({ tracker, before: after, after: archived });
	expect(listActivity(db, userId)[0]).toMatchObject({ about: 'Water', outcome: 'change' });
	const change = { field: 'archivedDay', before: null, after: '10 July 2026' };
	expect(listActivity(db, userId)[0].changes).toContainEqual(change);
	expect(archive({ tracker, archived: true }).before).toEqual(archived);
	expect(archive({ tracker, archived: false }).after).toEqual(after);
});

test('without room, a habit isn’t created or brought back, and the error says what to do', () => {
	const { tracker } = create(habit);
	archive({ tracker, archived: true });
	for (let i = 0; i < 6; i++) create(habit);
	const full = refused(400, '6 habits at a time. Archive or delete one to make room.');
	expect(() => create(habit)).toThrow(full);
	expect(() => archive({ tracker, archived: false })).toThrow(full);
	expect(listActivity(db, userId)[0]).toMatchObject({ outcome: 'refused' });
	expect(listTrackers(db, userId)).toHaveLength(7);
	create(budget);
	create(goal);
});

test('a tracker that can’t be read looks missing, and one that can isn’t changed', () => {
	for (const [part, sent] of [
		['habits', habit],
		['budgets', budget]
	] as const) {
		const { tracker } = create(sent);
		for (const change of [
			(access: Access) => edit({ tracker, name: 'x' }, access),
			(access: Access) => archive({ tracker, archived: true }, access)
		]) {
			expect(() => change({ ...all, [part]: 'none' })).toThrow(refused(404, 'no such tracker'));
			for (const level of ['read', 'log'] as const) {
				expect(() => change({ ...all, [part]: level })).toThrow(refused(403, 'can’t change'));
			}
		}
	}
	expect(() => edit({ tracker: 999, name: 'x' })).toThrow(refused(404, 'no such tracker'));
	expect(() => edit({ tracker: '1', name: 'x' })).toThrow(refused(404, 'no such tracker'));
});

test('a tracker is deleted with its entries, and the record says what went', () => {
	const { tracker, after } = create(habit);
	const { tracker: kept } = create({ ...habit, name: 'Tea' });
	for (const id of [tracker, kept]) changeEntry(db, userId, id, today, () => 5);
	const deleted = remove({ tracker, name: 'Water' });
	expect(deleted).toMatchObject({ tracker, name: 'Water', after: null });
	expect(deleted.before).toMatchObject({ name: 'Water', target: after.target, daysLogged: 1 });
	expect(listTrackers(db, userId).map(({ name }) => name)).toEqual(['Tea']);
	expect([...listEntries(db, userId, today).keys()]).toEqual([kept]);
	const [{ about, changes }] = listActivity(db, userId);
	expect(about).toBe('Water');
	expect(changes).toContainEqual({ field: 'target', before: '8 glasses', after: null });
	expect(changes).toContainEqual({ field: 'daysLogged', before: '1', after: null });
});

test('deleting needs its own level and the right name', () => {
	const { tracker } = create(habit);
	const { tracker: other } = create(budget);
	const sent = { tracker, name: 'Water' };
	expect(() => remove(sent, 'none')).toThrow(refused(404, 'no such tracker'));
	for (const level of ['read', 'log', 'change'] as const) {
		expect(() => remove(sent, level)).toThrow(refused(403, 'can’t delete'));
	}
	// This key can delete habits, but only change budgets.
	expect(() => remove({ tracker: other, name: 'Eating out' })).toThrow(refused(403, 'delete'));
	for (const name of ['Tea', 'water', '', undefined]) {
		expect(() => remove({ tracker, name })).toThrow(refused(400, ''));
	}
	expect(() => remove({ tracker: 999, name: 'Water' })).toThrow(refused(404, 'no such tracker'));
	expect(listTrackers(db, userId)).toHaveLength(2);
	expect(edit({ tracker, target: 6 }, { ...all, habits: 'delete' }).after.target).toBe(6);
});
