import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, test } from 'vitest';
import type { Access } from '#lib/access.ts';
import { readDay, readProgress, readTrackers } from './api.ts';
import { answerMcp } from './mcp.ts';
import { listActivity } from './db/activity.ts';
import { setMood } from './db/mood.ts';
import { openDatabase } from './db/open.ts';
import { createTracker, listTrackers } from './db/tracker.ts';
import { addUser, findLogin } from './db/user.ts';

let db: DatabaseSync;
let water: number;
const today = '2026-07-10';
const all: Access = { habits: 'log', budgets: 'log', mood: 'log', notes: 'log' };
const none: Access = { habits: 'none', budgets: 'none', mood: 'none', notes: 'none' };

beforeEach(() => {
	db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	const common = { unit: '', period: 'day', dueDay: null, missingIsZero: false } as const;
	const { id } = findLogin(db, 'robin')!;
	water = createTracker(db, id, { ...common, name: 'Water', rule: 'at_least', amount: 8 }, today);
	createTracker(db, id, { ...common, name: 'Coffees', rule: 'under', amount: 2 }, today);
	setMood(db, id, today, { value: 3, feelings: [], tags: [], note: 'Private' });
	return () => db.close();
});

const keyOf = (access: Access) => ({
	user: { id: findLogin(db, 'robin')!.id, username: 'robin', timeZone: 'UTC' },
	name: 'Test',
	access
});

interface Tool {
	name: string;
	annotations: { readOnlyHint: boolean };
}
interface Result {
	tools: Tool[];
	content: { text: string }[];
	isError?: boolean;
}

/** Asks like assistants do that use the version of MCP from 2025. */
async function ask(access: Access, method: string, params: object = {}): Promise<Response> {
	const request = new Request('http://localhost/mcp', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			accept: 'application/json, text/event-stream',
			'mcp-protocol-version': '2025-11-25'
		},
		body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
	});
	return answerMcp(db, { ...keyOf(access), today }, request);
}

/** The answer is JSON, or one event that holds it. */
async function resultOf(answer: Response): Promise<Result> {
	const text = await answer.text();
	const json = text.startsWith('{') ? text : /^data: (\{.*)$/m.exec(text)![1];
	return (JSON.parse(json) as { result: Result }).result;
}

const toolsFor = async (access: Access) =>
	(await resultOf(await ask(access, 'tools/list'))).tools.map(({ name }) => name);

async function call(access: Access, name: string, args: object = {}) {
	const result = await resultOf(await ask(access, 'tools/call', { name, arguments: args }));
	const { text } = result.content[0];
	return result.isError ? text : (JSON.parse(text) as object);
}

test('a key is only offered the tools it can use', async () => {
	const reading = ['list_trackers', 'read_day', 'read_progress'];
	expect(await toolsFor(all)).toEqual([...reading, 'log_amount', 'log_step', 'log_mood']);
	expect(await toolsFor({ ...none, habits: 'log' })).toEqual([
		...reading,
		'log_amount',
		'log_step'
	]);
	expect(await toolsFor({ ...none, budgets: 'log' })).toEqual([...reading, 'log_amount']);
	const changing = ['create_tracker', 'edit_tracker', 'archive_tracker'];
	const budgets = [...reading, 'log_amount', ...changing];
	expect(await toolsFor({ ...none, budgets: 'change' })).toEqual(budgets);
	expect(await toolsFor({ ...all, habits: 'change' })).toEqual([
		...(await toolsFor(all)),
		...changing
	]);
	expect(await toolsFor({ ...none, mood: 'log' })).toEqual([...reading, 'log_mood']);
	expect(await toolsFor({ habits: 'read', budgets: 'read', mood: 'read', notes: 'log' })).toEqual(
		reading
	);
	expect(await toolsFor({ ...none, notes: 'read' })).toEqual(['read_day']);
	const deleting = [...budgets, 'delete_tracker'];
	expect(await toolsFor({ ...none, budgets: 'delete' })).toEqual(deleting);
	const moods = [...reading, 'log_mood'];
	expect(await toolsFor({ ...none, mood: 'delete', notes: 'read' })).toEqual([
		...moods,
		'edit_labels'
	]);
	expect(await toolsFor({ ...none, mood: 'delete', notes: 'log' })).toEqual([
		...moods,
		...['delete_mood', 'edit_labels']
	]);
	expect(await toolsFor({ ...none, mood: 'change' })).toEqual([...moods, 'edit_labels']);
	expect(await toolsFor({ ...none, notes: 'change' })).toEqual(['read_day', 'set_weekly_change']);
	expect(await toolsFor({ ...none, todos: 'read' })).toEqual(['list_todos']);
	expect(await toolsFor({ ...none, todos: 'change' })).toEqual([
		...['list_todos', 'create_todo', 'edit_todo', 'finish_todo']
	]);
	expect(await toolsFor({ ...none, suggestions: 'read' })).toEqual(['read_suggestions']);
	expect(await toolsFor({ ...none, suggestions: 'log' })).toEqual(['read_suggestions', 'suggest']);
	// Nor can it use one that wasn't offered.
	const refused = await ask({ ...all, mood: 'read' }, 'tools/call', {
		name: 'log_mood',
		arguments: { value: 9 }
	});
	expect(await refused.text()).toContain('log_mood not found');
	expect(await call(all, 'read_day')).toMatchObject({ mood: { value: 3 } });
});

test('only tools that log or change aren’t marked as read-only', async () => {
	const { tools } = await resultOf(
		await ask(
			{
				...all,
				habits: 'delete',
				mood: 'delete',
				notes: 'delete',
				todos: 'change',
				suggestions: 'log'
			},
			'tools/list'
		)
	);
	for (const { name, annotations } of tools) {
		expect(annotations.readOnlyHint, name).toBe(/^(list|read)_/.test(name));
	}
});

test('reading gives the same as the API', async () => {
	for (const access of [all, { ...none, budgets: 'read' }] as Access[]) {
		const key = keyOf(access);
		expect(await call(access, 'list_trackers')).toEqual(readTrackers(db, key, today));
		expect(await call(access, 'read_day', { day: today })).toEqual(readDay(db, key, today, today));
		for (const view of ['week', 'month'] as const) {
			const progress = readProgress(db, key, { day: today, view, today });
			expect(await call(access, 'read_progress', { by: view })).toEqual(progress);
		}
	}
});

test('logging changes the day, and what’s wrong is explained', async () => {
	expect(await call(all, 'log_amount', { tracker: water, add: 2 })).toMatchObject({ after: 2 });
	expect(await call(all, 'log_amount', { tracker: water, set: null })).toMatchObject({ before: 2 });
	expect(await call(all, 'log_mood', { value: 6 })).toMatchObject({
		before: { value: 3 },
		after: { value: 6, note: 'Private' }
	});
	expect(await call(all, 'log_amount', { tracker: 999, add: 1 })).toMatch(/no such thing/);
	expect(await call(all, 'read_day', { day: '2026-07-11' })).toMatch(/until today/);
	expect(await call(all, 'log_mood', { feelings: ['Hungry'] })).toMatch(/Choose from: Happy/);
});

test('a change, a refused one and reading are recorded', async () => {
	await call(all, 'log_amount', { tracker: water, add: 2 });
	await call(all, 'log_amount', { tracker: water, add: 2, set: 2 });
	await call(all, 'read_progress', { by: 'month' });
	expect(listActivity(db, findLogin(db, 'robin')!.id)).toMatchObject([
		{ action: 'read_progress', outcome: 'read', about: 'July 2026' },
		{
			action: 'log_amount',
			outcome: 'refused',
			about: 'Water',
			reason: 'Send either “set” or “add”.'
		},
		{ keyName: 'Test', outcome: 'change', changes: [{ field: 'amount', before: null, after: '2' }] }
	]);
});

test('a call that doesn’t fit the tool’s description is explained and recorded', async () => {
	const calls: [name: string, sent: object, reason: RegExp][] = [
		['list_trackers', { all: true }, /no field “all”. Send nothing/],
		['read_day', { dya: today }, /no field “dya”/],
		['read_progress', { by: 'decade' }, /“by” is/],
		['read_progress', { form: today }, /no field “form”/],
		['log_amount', { add: 1 }, /no such thing/],
		['log_amount', { tracker: water, add: -1 }, /as a number/],
		['log_step', { step: 1, finished: 'yes' }, /true or false/],
		['log_mood', { value: 5.5 }, /Choose a mood/],
		['log_mood', { value: 5, note: 'x'.repeat(141) }, /140/],
		['create_tracker', { kind: 'habit', period: 'day' }, /Enter a name/],
		['create_tracker', { kind: 'chore', name: 'Dishes' }, /“kind” is/]
	];
	for (const [name, sent, reason] of calls) {
		expect(await call({ ...all, habits: 'change' }, name, sent), name).toMatch(reason);
		const [entry] = listActivity(db, findLogin(db, 'robin')!.id);
		expect(entry).toMatchObject({ action: name, outcome: 'refused' });
		expect(entry.reason).toMatch(reason);
	}
	expect(listActivity(db, findLogin(db, 'robin')!.id)).toHaveLength(calls.length);
	expect(await resultOf(await ask(all, 'tools/call', { name: 'list_trackers' }))).toHaveProperty(
		'content'
	);
	expect(listActivity(db, findLogin(db, 'robin')!.id)[0].outcome).toBe('read');
});

test('a tracker is created, edited, archived and deleted, and what’s wrong is explained and recorded', async () => {
	const access: Access = { ...all, habits: 'change' };
	const goal = { kind: 'goal', name: 'Trip', steps: ['Book', 'Pack'] };
	expect(await call(access, 'create_tracker', goal)).toMatchObject({
		before: null,
		after: { kind: 'goal', name: 'Trip', target: 2, steps: [{ name: 'Book' }, { name: 'Pack' }] }
	});
	expect(await call(access, 'edit_tracker', { tracker: water, target: 6 })).toMatchObject({
		before: { target: 8 },
		after: { target: 6 }
	});
	const archive = { tracker: water, archived: true };
	expect(await call(access, 'archive_tracker', archive)).toMatchObject({
		before: { archivedDay: null },
		after: { archivedDay: today }
	});
	const remove = { tracker: water, name: 'Water' };
	expect(await call({ ...all, habits: 'delete' }, 'delete_tracker', remove)).toMatchObject({
		before: { name: 'Water' },
		after: null
	});
	const budget = { kind: 'budget', name: 'Snacks', period: 'day', target: 2 };
	expect(await call(access, 'create_tracker', budget)).toBe('This key can’t create a budget.');
	expect(listActivity(db, findLogin(db, 'robin')!.id)).toMatchObject([
		{ action: 'create_tracker', outcome: 'refused', reason: 'This key can’t create a budget.' },
		{ action: 'delete_tracker', outcome: 'change', about: 'Water' },
		{ action: 'archive_tracker', outcome: 'change', about: 'Water' },
		{ action: 'edit_tracker', outcome: 'change', about: 'Water' },
		{ action: 'create_tracker', outcome: 'change', about: 'Trip' }
	]);
});

test('a deletion that’s refused deletes nothing and is recorded', async () => {
	const { id } = findLogin(db, 'robin')!;
	const remove = { tracker: water, name: 'Water' };
	const calls: [access: Access, sent: object, reason: RegExp][] = [
		// The tool is offered because of the budgets, but Water is a habit.
		[{ ...all, habits: 'change', budgets: 'delete' }, remove, /can’t delete that tracker/],
		[{ ...all, habits: 'delete' }, { ...remove, name: 'Coffees' }, /Nothing was deleted/],
		[{ ...all, habits: 'delete' }, { tracker: water }, /name/]
	];
	for (const [access, sent, reason] of calls) {
		expect(await call(access, 'delete_tracker', sent)).toMatch(reason);
		const [entry] = listActivity(db, id);
		expect(entry).toMatchObject({ action: 'delete_tracker', outcome: 'refused' });
		expect(entry.reason).toMatch(reason);
	}
	// A key that can only change trackers doesn't have the tool, also when it asks for it by name.
	const change: Access = { ...all, habits: 'change', budgets: 'change' };
	expect(await toolsFor(change)).not.toContain('delete_tracker');
	await ask(change, 'tools/call', { name: 'delete_tracker', arguments: remove });
	expect(listTrackers(db, id).map(({ name }) => name)).toEqual(['Water', 'Coffees']);
});

test('an unexpected problem isn’t shown to the assistant', async () => {
	db.exec('DROP TABLE mood_label');
	expect(await call(all, 'read_day')).toBe('Something went wrong in Pillar.');
	expect(listActivity(db, findLogin(db, 'robin')!.id)).toMatchObject([{ outcome: 'refused' }]);
});
