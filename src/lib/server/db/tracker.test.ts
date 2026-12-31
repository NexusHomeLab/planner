import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import { targetOn } from '#lib/tracker.ts';
import { changeEntry, changeStep } from './entry.ts';
import { listReached } from './goal.ts';
import { openDatabase } from './open.ts';
import {
	archiveTracker,
	countEntries,
	createTracker,
	deleteTracker,
	getTracker,
	listTrackers,
	restoreTracker,
	updateTracker,
	type NewTracker,
	type TrackerChanges
} from './tracker.ts';
import { addUser, setTimeZone } from './user.ts';

const robin = 1;
const sam = 2;
let db: DatabaseSync;

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	return () => db.close();
});

const plain = { unit: '', area: '', period: null, dueDay: null, missingIsZero: false };
const water: NewTracker = {
	...plain,
	name: 'Drink water',
	unit: 'glasses',
	rule: 'at_least',
	period: 'day',
	amount: 8
};
const run: NewTracker = {
	...plain,
	name: 'Run a 10K',
	rule: 'reach',
	dueDay: '2027-03-28',
	steps: ['Run 2K', 'Run 4K', 'Run 6K']
};
const changes: TrackerChanges = {
	everyDay: false,
	name: 'Drink water',
	unit: 'glasses',
	dueDay: null,
	area: '',
	start: null,
	missingIsZero: false,
	amount: 8,
	stepNames: new Map(),
	stepDays: new Map(),
	newSteps: []
};

// The examples in docs/design/mockup.html.
const examples: NewTracker[] = [
	water,
	{ ...plain, name: 'Move', unit: 'min', rule: 'at_least', period: 'day', amount: 30 },
	{ ...plain, name: 'Asleep by 11', rule: 'at_least', period: 'day', amount: 1 },
	{ ...plain, name: 'Swim', unit: 'times', rule: 'at_least', period: 'week', amount: 3 },
	{
		...plain,
		name: 'Eating out',
		unit: '$',
		rule: 'under',
		period: 'month',
		amount: 240,
		missingIsZero: true
	},
	{ ...plain, name: 'Screen time', unit: 'min', rule: 'under', period: 'week', amount: 420 },
	{ ...plain, name: 'Calories', unit: 'cal', rule: 'under', period: 'day', amount: 2100 },
	{
		...plain,
		name: 'Read 5 books',
		unit: 'books',
		rule: 'reach',
		amount: 5,
		dueDay: '2027-03-31',
		area: 'Learning'
	},
	{ ...plain, name: 'Emergency fund', unit: '$', rule: 'reach', amount: 2000 }
];

test('every kind of tracker comes back as it was created', () => {
	for (const example of examples) createTracker(db, robin, example, '2026-07-06');
	expect(listTrackers(db, robin)).toEqual(
		examples.map((example, index) => {
			const { amount, ...rest } = example as typeof example & { amount: number };
			return {
				start: null,
				...rest,
				id: index + 1,
				startDay: '2026-07-06',
				archivedDay: null,
				targets: [{ fromDay: '2026-07-06', amount }],
				steps: []
			};
		})
	);
});

test('changing a target only affects days from then on', () => {
	const id = createTracker(db, robin, water, '2026-07-06');
	updateTracker(db, robin, id, { ...changes, amount: 10 }, '2026-07-20');
	updateTracker(db, robin, id, { ...changes, amount: 6 }, '2026-07-20');

	const tracker = getTracker(db, robin, id)!;
	expect(targetOn(tracker, '2026-07-06')).toBe(8);
	expect(targetOn(tracker, '2026-07-19')).toBe(8);
	expect(targetOn(tracker, '2026-07-20')).toBe(6);
	expect(targetOn(tracker, '2027-01-01')).toBe(6);
});

test('a new target also counts when another time zone made today an earlier date', () => {
	const id = createTracker(db, robin, water, '2026-07-06');
	updateTracker(db, robin, id, { ...changes, amount: 10 }, '2026-07-21');
	// The form shows the 8 of that day, so saving it as it is leaves the next day's 10.
	updateTracker(db, robin, id, { ...changes, amount: 8 }, '2026-07-20');
	expect(targetOn(getTracker(db, robin, id)!, '2026-07-21')).toBe(10);

	updateTracker(db, robin, id, { ...changes, amount: 10 }, '2026-07-20');
	expect(targetOn(getTracker(db, robin, id)!, '2026-07-20')).toBe(10);
	updateTracker(db, robin, id, { ...changes, amount: 6 }, '2026-07-20');
	expect(targetOn(getTracker(db, robin, id)!, '2026-07-21')).toBe(6);
	expect(targetOn(getTracker(db, robin, id)!, '2026-07-19')).toBe(8);
});

test('a target can also be corrected for every day', () => {
	const id = createTracker(db, robin, water, '2026-07-06');
	updateTracker(db, robin, id, { ...changes, amount: 10 }, '2026-07-20');
	updateTracker(db, robin, id, { ...changes, amount: 10, everyDay: true }, '2026-07-25');
	expect(getTracker(db, robin, id)!.targets).toEqual([{ fromDay: '2026-07-06', amount: 10 }]);
});

test('saving without changing the target doesn’t add one', () => {
	const id = createTracker(db, robin, water, '2026-07-06');
	updateTracker(db, robin, id, { ...changes, name: 'Water' }, '2026-07-20');
	expect(getTracker(db, robin, id)).toMatchObject({
		name: 'Water',
		targets: [{ fromDay: '2026-07-06', amount: 8 }]
	});
});

test('steps can be renamed, added and removed, but a finished one can’t be removed', () => {
	const id = createTracker(db, robin, run, '2026-07-06');
	db.exec(`UPDATE tracker_step SET finished_day = '2026-07-10' WHERE position = 1`);
	const [first, second, third] = getTracker(db, robin, id)!.steps;
	const stepNames = new Map([
		[first.id, ''],
		[second.id, ''],
		[third.id, 'Run 5K']
	]);
	updateTracker(
		db,
		robin,
		id,
		{ ...changes, amount: null, stepNames, newSteps: ['Run 10K'] },
		'2026-07-20'
	);

	const tracker = getTracker(db, robin, id)!;
	expect(tracker.steps.map((step) => [step.name, step.finishedDay])).toEqual([
		['Run 2K', '2026-07-10'],
		['Run 5K', null],
		['Run 10K', null]
	]);
	expect(targetOn(tracker, '2026-07-20')).toBe(3);
});

test('a goal always keeps a step or an amount', () => {
	const id = createTracker(db, robin, run, '2026-07-06');
	const before = getTracker(db, robin, id)!;
	const stepNames = new Map(before.steps.map((step) => [step.id, '']));
	expect(() =>
		updateTracker(db, robin, id, { ...changes, amount: null, stepNames }, '2026-07-20')
	).toThrow('at least one step');
	expect(getTracker(db, robin, id)).toEqual(before);
	expect(() => createTracker(db, robin, { ...run, steps: [] }, '2026-07-06')).toThrow();

	const kept = { ...changes, amount: null, stepNames };
	updateTracker(db, robin, id, { ...kept, newSteps: ['Run 10K'] }, '2026-07-20');
	expect(getTracker(db, robin, id)?.steps.map((step) => step.name)).toEqual(['Run 10K']);
});

test('with an amount, that’s what counts from the start, and steps have no dates', () => {
	const id = createTracker(db, robin, { ...run, dueDay: '2026-08-31' }, '2026-07-06');
	const due = { ...changes, name: 'Run', dueDay: '2026-08-31', amount: 500 };
	expect(() => updateTracker(db, robin, id, due, '2026-08-30')).toThrow('is late');
	updateTracker(db, robin, id, due, '2026-07-10');
	const goal = getTracker(db, robin, id)!;
	expect(goal.targets).toEqual([{ fromDay: '2026-07-06', amount: 500 }]);
	expect(goal.steps.map(({ dueDay }) => dueDay)).toEqual([null, null, null]);

	// The steps aren't needed any more, and can be added again.
	const stepNames = new Map(goal.steps.map((step) => [step.id, '']));
	updateTracker(db, robin, id, { ...due, stepNames }, '2026-07-10');
	expect(getTracker(db, robin, id)!.steps).toEqual([]);
	updateTracker(db, robin, id, { ...due, newSteps: ['Shoes'] }, '2026-07-10');
	expect(getTracker(db, robin, id)!.steps).toMatchObject([{ name: 'Shoes', dueDay: null }]);
});

test('archiving keeps the history, and can be undone', () => {
	const id = createTracker(db, robin, water, '2026-07-06');
	db.exec(`INSERT INTO entry (tracker_id, day, amount) VALUES (${id}, '2026-07-07', 8)`);
	expect(archiveTracker(db, robin, id, '2026-07-20')).toBe(true);
	expect(getTracker(db, robin, id)?.archivedDay).toBe('2026-07-20');
	expect(db.prepare('SELECT count(*) AS n FROM entry').get()).toEqual({ n: 1 });
	archiveTracker(db, robin, id, '2026-07-25');
	expect(getTracker(db, robin, id)!.archivedDay).toBe('2026-07-20');
	restoreTracker(db, robin, id, '2026-07-21');
	expect(getTracker(db, robin, id)?.archivedDay).toBeNull();
});

test('deleting takes everything about it, and nothing else', () => {
	const id = createTracker(db, robin, water, '2026-07-06');
	const goal = createTracker(db, robin, run, '2026-07-06');
	const other = createTracker(db, robin, { ...water, name: 'Kept' }, '2026-07-06');
	db.exec(`INSERT INTO entry (tracker_id, day, amount) VALUES (${id}, '2026-07-07', 8), (${id}, '2026-07-08', 0),
		(${other}, '2026-07-07', 8)`);
	expect(countEntries(db, robin, id)).toBe(2);
	expect(countEntries(db, sam, id)).toBe(0);
	expect(deleteTracker(db, robin, id)).toBe(true);
	expect(deleteTracker(db, robin, goal)).toBe(true);
	expect(listTrackers(db, robin).map(({ name }) => name)).toEqual(['Kept']);
	for (const table of ['entry', 'tracker_target']) {
		expect(db.prepare(`SELECT DISTINCT tracker_id FROM ${table}`).all()).toEqual([
			{ tracker_id: other }
		]);
	}
	expect(db.prepare('SELECT * FROM tracker_step').all()).toEqual([]);
});

test('another person’s tracker looks the same as a missing one', () => {
	const id = createTracker(db, robin, run, '2026-07-06');
	const before = getTracker(db, robin, id);
	for (const wanted of [id, 999]) {
		expect(getTracker(db, sam, wanted)).toBeUndefined();
		expect(updateTracker(db, sam, wanted, changes, '2026-07-20')).toBe(false);
		expect(archiveTracker(db, sam, wanted, '2026-07-20')).toBe(false);
		expect(deleteTracker(db, sam, wanted)).toBe(false);
	}
	expect(listTrackers(db, sam)).toEqual([]);
	expect(getTracker(db, robin, id)).toEqual(before);
});

test('a goal counts until the day after it’s reached', () => {
	const day = '2026-07-20';
	const add = (tracker: NewTracker) => createTracker(db, robin, tracker, day);
	const savings: NewTracker = { ...plain, name: 'Save', rule: 'reach', amount: 100 };
	const [steps, amount] = [run, savings, run].map(add);
	for (const { id } of getTracker(db, robin, steps)!.steps) changeStep(db, robin, id, null, day);
	changeEntry(db, robin, amount, day, () => 100);
	expect(listReached(db, robin, day)).toEqual(
		new Map([
			[steps, day],
			[amount, day]
		])
	);
	expect(() => add(run)).toThrow('3 goals at a time');
	createTracker(db, robin, run, '2026-07-21');
	createTracker(db, robin, run, '2026-07-21');
	expect(() => createTracker(db, robin, run, '2026-07-21')).toThrow('3 goals at a time');
	// A star needs no room to come back.
	archiveTracker(db, robin, steps, day);
	expect(restoreTracker(db, robin, steps, '2026-07-21')).toBe(true);
	expect(listReached(db, sam, day)).toEqual(new Map());
});

test('there’s room for 6 habits and 3 goals, besides budgets and archived ones', () => {
	const add = (tracker: NewTracker, user = robin) => createTracker(db, user, tracker, '2026-07-06');
	const budget: NewTracker = { ...water, rule: 'under' };
	const [first] = Array.from({ length: 6 }, () => add(water));
	const [goal] = Array.from({ length: 3 }, () => add(run));
	expect(() => add(water)).toThrow('6 habits at a time. Archive or delete one');
	expect(() => add(run)).toThrow('3 goals at a time');
	expect(listTrackers(db, robin)).toHaveLength(9);
	for (let i = 0; i < 7; i++) add(budget);
	add(water, sam);

	archiveTracker(db, robin, first, '2026-07-20');
	const next = add(water);
	expect(() => restoreTracker(db, robin, first, '2026-07-21')).toThrow('6 habits at a time');
	expect(getTracker(db, robin, first)!.archivedDay).toBe('2026-07-20');
	// It's already there, so it needs no room.
	expect(restoreTracker(db, robin, next, '2026-07-21')).toBe(true);
	deleteTracker(db, robin, next);
	expect(restoreTracker(db, robin, first, '2026-07-21')).toBe(true);
	deleteTracker(db, robin, goal);
	add(run);
});

test('someone with more habits than there’s room for keeps them all', () => {
	const add = () => createTracker(db, robin, water, '2026-07-06');
	const ids = Array.from({ length: 6 }, add);
	db.exec("UPDATE tracker SET archived_day = '2026-07-07'");
	ids.push(add(), add());
	db.exec('UPDATE tracker SET archived_day = NULL');

	expect(updateTracker(db, robin, ids[7], { ...changes, name: 'Tea' }, '2026-07-08')).toBe(true);
	expect(add).toThrow('6 habits at a time');
	// Seven are left, and then six.
	for (const id of ids.slice(0, 2)) {
		archiveTracker(db, robin, id, '2026-07-08');
		expect(add).toThrow('6 habits at a time');
	}
	archiveTracker(db, robin, ids[2], '2026-07-08');
	add();
});

const days = (id: number) => getTracker(db, robin, id)!.steps.map(({ dueDay }) => dueDay);
const monday = '2026-07-06';

test('the dates of steps are spread evenly up to the due day', () => {
	const id = createTracker(db, robin, { ...run, dueDay: '2026-07-16' }, monday);
	expect(days(id)).toEqual(['2026-07-09', '2026-07-13', '2026-07-16']);
	expect(days(createTracker(db, robin, { ...run, dueDay: null }, monday))).toEqual(
		Array(3).fill(null)
	);
	// One that's over before it starts has none, so nothing is late at once.
	expect(days(createTracker(db, robin, { ...run, dueDay: '2026-07-01' }, monday))).toEqual(
		Array(3).fill(null)
	);
});

test('a goal that was over gets dates when its due day moves', () => {
	const id = createTracker(db, robin, { ...run, dueDay: '2026-07-01' }, monday);
	const save = (dueDay: string) =>
		updateTracker(db, robin, id, { ...changes, amount: null, name: 'Run', dueDay }, monday);
	save('2026-07-01');
	expect(days(id)).toEqual(Array(3).fill(null));
	save('2026-07-16');
	expect(days(id)).toEqual(['2026-07-09', '2026-07-13', '2026-07-16']);
});

test('dates can be moved up to the due day, and the last step always has that day', () => {
	const id = createTracker(db, robin, { ...run, dueDay: '2026-07-16' }, monday);
	const [first, second, last] = getTracker(db, robin, id)!.steps;
	const save = (dueDay: string | null, changed: [number, string][], more = {}, today = monday) =>
		updateTracker(
			db,
			robin,
			id,
			{ ...changes, amount: null, name: 'Run', dueDay, stepDays: new Map(changed), ...more },
			today
		);
	save('2026-07-16', [[first.id, '2026-07-07']]);
	expect(days(id)).toEqual(['2026-07-07', '2026-07-13', '2026-07-16']);
	// With an earlier due day, nothing is due after it.
	save('2026-07-10', [
		[first.id, '2026-07-07'],
		[second.id, '2026-07-13']
	]);
	expect(days(id)).toEqual(['2026-07-07', '2026-07-10', '2026-07-10']);
	save('2026-07-20', [[last.id, '2026-07-07']], { newSteps: ['Run 21K'] });
	expect(days(id)).toEqual(['2026-07-07', '2026-07-10', '2026-07-07', '2026-07-20']);

	for (const day of ['2026-07-05', '2026-07-21']) {
		expect(() => save('2026-07-20', [[first.id, day]])).toThrow('from today to the due day');
	}
	expect(() => save('2026-07-05', [])).toThrow('hasn’t passed');

	// A date that has passed stays, and there's no way around it.
	const late = '2026-07-08';
	save('2026-07-20', [[first.id, '2026-07-19']], {}, late);
	expect(days(id)[0]).toBe('2026-07-07');
	expect(() => save(null, [], {}, late)).toThrow('is late');
	expect(() => save('2026-07-20', [], { stepNames: new Map([[first.id, '']]) }, late)).toThrow(
		'can’t be removed'
	);

	changeStep(db, robin, first.id, null, late);
	changeStep(db, robin, last.id, null, late);
	save(null, [], {}, late);
	expect(days(id)).toEqual(['2026-07-07', null, '2026-07-07', null]);
	save('2026-07-18', [], {}, late);
	expect(days(id)).toEqual(['2026-07-07', '2026-07-13', '2026-07-07', '2026-07-18']);
});

test('a new tracker starts today when another time zone makes it the day before', () => {
	const id = createTracker(db, robin, water, '2026-07-09');
	const goal = createTracker(db, robin, run, '2026-07-09');
	const old = createTracker(db, robin, water, '2026-07-01');
	const theirs = createTracker(db, sam, water, '2026-07-09');
	setTimeZone(db, robin, 'Pacific/Pago_Pago', '2026-07-08');
	const moved = getTracker(db, robin, id)!;
	expect(moved.startDay).toBe('2026-07-08');
	expect(targetOn(moved, '2026-07-08')).toBe(8);
	expect(moved.targets).toHaveLength(1);
	expect(getTracker(db, robin, goal)!.startDay).toBe('2026-07-08');
	expect(getTracker(db, robin, old)!.startDay).toBe('2026-07-01');
	expect(getTracker(db, sam, theirs)!.startDay).toBe('2026-07-09');
	// A day later than before, nothing has to move.
	setTimeZone(db, robin, 'Pacific/Kiritimati', '2026-07-10');
	expect(getTracker(db, robin, id)!.startDay).toBe('2026-07-08');
});
