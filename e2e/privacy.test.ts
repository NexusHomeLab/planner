import { globSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
	expect,
	test,
	type APIRequestContext,
	type APIResponse,
	type PlaywrightWorkerArgs
} from '@playwright/test';
import type { Access } from '../src/lib/access.ts';
import { addActivity, listActivity } from '../src/lib/server/db/activity.ts';
import { createKey, listKeys, useKey } from '../src/lib/server/db/api-key.ts';
import { changeEntry, changeStep, listEntries } from '../src/lib/server/db/entry.ts';
import { changeLabels, listLabels, listMoods, setMood } from '../src/lib/server/db/mood.ts';
import { createInvitation, listInvitations } from '../src/lib/server/db/invitation.ts';
import { addLogEntry, addLogTodo, listLog } from '../src/lib/server/db/log.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { archiveTracker, createTracker, listTrackers } from '../src/lib/server/db/tracker.ts';
import {
	createTodo,
	finishTodo,
	listPostponed,
	listTodos,
	moveTodo
} from '../src/lib/server/db/todo.ts';
import { createSuggestion, listSuggestions } from '../src/lib/server/db/suggestion.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { getWeeklyChange, setWeeklyChange } from '../src/lib/server/db/weekly-change.ts';
import { addPerson, databasePath, password } from './person.ts';

/*
 * Signs in as one person and tries every page and action with another person's data. A new route or
 * action has to be added to one of the three lists below, or the last test fails.
 */

const day = '2026-07-08';

/** What one person has that an address or a form can point to. */
interface Ids {
	habit: number;
	budget: number;
	archived: number;
	goal: number;
	savings: number;
	fallen: number;
	todo: number;
	doneTodo: number;
	/** In the backlog. */
	waiting: number;
	suggestion: number;
	reminder: number;
	/** In the log. */
	entry: number;
	openStep: number;
	finishedStep: number;
	tag: number;
	key: number;
	invitation: number;
}
const missing: Ids = {
	habit: 999999999,
	budget: 999999999,
	archived: 999999999,
	goal: 999999999,
	savings: 999999999,
	fallen: 999999999,
	todo: 999999999,
	doneTodo: 999999999,
	waiting: 999999999,
	suggestion: 999999999,
	reminder: 999999999,
	entry: 999999999,
	openStep: 999999999,
	finishedStep: 999999999,
	tag: 999999999,
	key: 999999999,
	invitation: 999999999
};

/** Addresses to read, by route. */
const pages: Record<string, (ids: Ids) => string[]> = {
	// Before the API, because using that adds to it.
	// First, because everything includes what the other addresses record about being read.
	'GET /settings/export/[file]': () =>
		[
			'everything.json',
			'trackers.csv',
			'amounts.csv',
			'steps.csv',
			'moods.csv',
			'todos.csv',
			'log.csv'
		].map((file) => `/settings/export/${file}`),
	'GET /settings/keys/activity': () => [
		'/settings/keys/activity',
		'/settings/keys/activity?show=all',
		'/settings/keys/activity?show=all&before=999999999'
	],
	// Only leads to the two pages with keys.
	'GET /keys/[...rest]': () => ['/keys', '/keys/activity'],
	// First, because using a key shows on the page with keys.
	'GET /api/trackers': () => ['/api/trackers'],
	'GET /api/day': () => ['/api/day', `/api/day?day=${day}`],
	'GET /api/progress': () => ['/api/progress', `/api/progress?by=month&day=${day}`],
	'GET /api/todos': () => ['/api/todos'],
	'GET /api/suggestions': () => ['/api/suggestions'],
	'GET /': () => ['/', `/?day=${day}`],
	'GET /progress': () =>
		['week', 'month', 'year'].flatMap((by) => [
			`/progress?by=${by}`,
			`/progress?by=${by}&day=${day}`
		]),
	'GET /week': () => ['/week', `/week?day=${day}`],
	'GET /habits/[id]': ({ habit }) => [`/habits/${habit}`, `/habits/${habit}?day=${day}&to=${day}`],
	'GET /goals': () => ['/goals', '/goals?from=week'],
	'GET /todos/[id]': ({ todo }) => [`/todos/${todo}`],
	'GET /log': () => ['/log', `/log?day=${day}`],
	'GET /log/[id]': ({ entry }) => [`/log/${entry}`],
	'GET /trackers': (ids) => ['/trackers', '/trackers?kind=goal', `/trackers?delete=${ids.budget}`],
	'GET /trackers/[id]': (ids) => [
		`/trackers/${ids.budget}`,
		`/trackers/${ids.archived}`,
		`/trackers/${ids.goal}`
	],
	'GET /settings': () => ['/settings'],
	'GET /settings/keys': () => ['/settings/keys'],
	'GET /settings/invitations': () => ['/settings/invitations'],
	// Someone who's logged in has no use for one.
	'GET /invite/[token]': () => ['/invite/made-up'],
	'GET /settings/delete': () => ['/settings/delete'],
	// Nothing, because people have accounts here.
	'GET /setup': () => ['/setup'],
	'GET /login': () => ['/login'],
	'GET /login/forgotten': () => ['/login/forgotten'],
	'GET /health': () => ['/health']
};
/** Nothing that `fill` adds is on these. Each is the start of a route with its address, as `read` writes them. */
const withoutData = [
	'GET /settings /settings',
	'GET /settings/delete',
	'GET /settings/invitations',
	'GET /invite/',
	'GET /keys/',
	'GET /setup',
	'GET /login',
	'GET /health'
];

type Form = Record<string, string | number | boolean>;
/** A request to use one of the tools for assistants. */
const use = (name: string, args: Record<string, unknown>) => ({
	...{ jsonrpc: '2.0', id: 1, method: 'tools/call' },
	params: { name, arguments: args }
});
type Attempt = (ids: Ids, own: Ids) => [address: string, form: Form | Record<string, unknown>];

/** Every action that changes someone's data. Each one works with the person's own ids. */
const actions: Record<string, Attempt[]> = {
	'POST /?/set': [
		({ budget }) => [`/?/set&day=${day}`, { tracker: budget, amount: 5 }],
		({ budget }) => [`/?/set&day=${day}`, { tracker: budget, amount: '' }]
	],
	// Someone else's habit, from the page of one's own. The answers have the page's address in them.
	'POST /habits/[id]?/set': [
		({ habit }, own) => [`/habits/${own.habit}?/set&day=${day}`, { tracker: habit, amount: 5 }]
	],
	'POST /habits/[id]?/undo': [
		({ habit }, own) => [
			`/habits/${own.habit}?/undo&day=${day}`,
			{ tracker: habit, before: 5, after: 1 }
		]
	],
	// The page is always about today, so the day is in the form.
	'POST /goals?/changeTotal': [
		({ savings }) => ['/goals?/changeTotal', { tracker: savings, day, amount: 5 }]
	],
	'POST /goals?/measure': [
		({ savings }) => ['/goals?/measure', { tracker: savings, day, amount: 5 }]
	],
	'POST /goals?/finishStep': [({ openStep }) => ['/goals?/finishStep', { step: openStep, day }]],
	'POST /goals?/reopenStep': [
		({ finishedStep }) => ['/goals?/reopenStep', { step: finishedStep, day }]
	],
	'POST /goals?/rebuild': [
		({ fallen }) => ['/goals?/rebuild', { goal: fallen, dueDay: '2099-12-31' }]
	],
	'POST /goals?/undo': [
		({ budget }) => ['/goals?/undo', { tracker: budget, day, before: 1, after: 4321 }]
	],
	'POST /?/addTodo': [() => ['/?/addTodo', { name: 'Changed' }]],
	'POST /?/finishTodo': [({ todo }) => ['/?/finishTodo', { todo, day }]],
	'POST /?/reopenTodo': [({ doneTodo }) => ['/?/reopenTodo', { todo: doneTodo }]],
	'POST /?/moveTodo': [({ todo }) => ['/?/moveTodo', { todo, to: 'backlog' }]],
	'POST /?/addSuggestion': [
		({ suggestion }) => ['/?/addSuggestion', { suggestion }],
		// One for something in the backlog.
		({ reminder }) => ['/?/addSuggestion', { suggestion: reminder }]
	],
	'POST /?/declineSuggestion': [({ suggestion }) => ['/?/declineSuggestion', { suggestion }]],
	'POST /log?/add': [
		() => ['/log?/add', { kind: 'note', text: 'Changed', day }],
		() => ['/log?/add', { kind: 'todo', text: 'Changed', day }]
	],
	'POST /log/[id]?/save': [({ entry }) => [`/log/${entry}?/save`, { text: 'Changed' }]],
	'POST /log/[id]?/delete': [({ entry }) => [`/log/${entry}?/delete`, {}]],
	'POST /todos/[id]?/save': [({ todo }) => [`/todos/${todo}?/save`, { name: 'Changed' }]],
	'POST /todos/[id]?/delete': [({ todo }) => [`/todos/${todo}?/delete`, {}]],
	'POST /?/postponeStep': [({ openStep }) => ['/?/postponeStep', { step: openStep }]],
	'POST /?/finishStep': [({ openStep }) => [`/?/finishStep&day=${day}`, { step: openStep }]],
	'POST /?/reopenStep': [
		({ finishedStep }) => [`/?/reopenStep&day=${day}`, { step: finishedStep }]
	],
	'POST /?/undo': [
		({ budget }) => [`/?/undo&day=${day}`, { tracker: budget, before: 1, after: 4321 }]
	],
	'POST /?/setMood': [() => [`/?/setMood&day=${day}`, { mood: 9, note: 'Changed' }]],
	'POST /?/setScore': [() => ['/?/setScore', { day, mood: 9 }]],
	'POST /?/removeMood': [() => [`/?/removeMood&day=${day}`, {}]],
	'POST /?/setLabels': [
		({ tag }) => ['/?/setLabels', { kind: 'tag', [`label-${tag}`]: 'Changed' }],
		({ tag }) => ['/?/setLabels', { kind: 'tag', [`label-${tag}`]: '' }]
	],
	'POST /api/trackers': [
		() => ['/api/trackers', { kind: 'habit', name: 'Changed', period: 'day', target: 1 }]
	],
	'POST /api/trackers/edit': [
		({ budget }) => ['/api/trackers/edit', { tracker: budget, target: 7 }],
		// Someone else's step, sent with one's own goal.
		...(['openStep', 'finishedStep'] as const).map((step): Attempt => (ids, { goal }) => [
			'/api/trackers/edit',
			{ tracker: goal, steps: [{ id: ids[step], name: 'Changed' }] }
		])
	],
	'POST /api/trackers/archive': [
		({ budget }) => ['/api/trackers/archive', { tracker: budget, archived: true }],
		({ archived }) => ['/api/trackers/archive', { tracker: archived, archived: false }]
	],
	'POST /api/labels': [() => ['/api/labels', { kind: 'tag', remove: ['Visible label'] }]],
	'POST /api/weekly-change': [
		() => ['/api/weekly-change', { note: 'Changed' }],
		() => ['/api/weekly-change', { note: '' }]
	],
	'POST /api/mood/delete': [() => ['/api/mood/delete', { day }]],
	'POST /api/trackers/delete': [
		({ budget }) => ['/api/trackers/delete', { tracker: budget, name: 'Visible budget' }]
	],
	'POST /api/log/amount': [
		({ budget }) => ['/api/log/amount', { tracker: budget, day, set: 5 }],
		({ budget }) => ['/api/log/amount', { tracker: budget, day, add: 5 }]
	],
	'POST /api/log/step': [
		({ openStep }) => ['/api/log/step', { step: openStep, day, finished: true }],
		({ finishedStep }) => ['/api/log/step', { step: finishedStep, day, finished: false }]
	],
	'POST /api/log/mood': [() => ['/api/log/mood', { day, value: 9, note: 'Changed' }]],
	'POST /api/todos': [() => ['/api/todos', { name: 'Changed' }]],
	'POST /api/todos/edit': [({ todo }) => ['/api/todos/edit', { todo, name: 'Changed' }]],
	'POST /api/todos/finish': [
		({ todo }) => ['/api/todos/finish', { todo, finished: true }],
		({ doneTodo }) => ['/api/todos/finish', { todo: doneTodo, finished: false }]
	],
	'POST /api/suggestions': [
		() => ['/api/suggestions', { name: 'Changed', reason: 'Changed' }],
		({ waiting }) => ['/api/suggestions', { todo: waiting, reason: 'Changed' }]
	],
	'POST /mcp': [
		({ waiting }) => ['/mcp', use('suggest', { todo: waiting, reason: 'Changed' })],
		() => ['/mcp', use('create_todo', { name: 'Changed' })],
		({ todo }) => ['/mcp', use('edit_todo', { todo, name: 'Changed' })],
		({ todo }) => ['/mcp', use('finish_todo', { todo, finished: true })],
		({ budget }) => ['/mcp', use('log_amount', { tracker: budget, day, set: 5 })],
		({ openStep }) => ['/mcp', use('log_step', { step: openStep, day, finished: true })],
		() => ['/mcp', use('log_mood', { day, value: 9, note: 'Changed' })],
		() => ['/mcp', use('create_tracker', { kind: 'goal', name: 'Changed', target: 1 })],
		({ budget }) => ['/mcp', use('edit_tracker', { tracker: budget, name: 'Changed' })],
		({ budget }) => ['/mcp', use('archive_tracker', { tracker: budget, archived: true })],
		({ budget }) => ['/mcp', use('delete_tracker', { tracker: budget, name: 'Visible budget' })],
		() => ['/mcp', use('delete_mood', { day })],
		() => ['/mcp', use('edit_labels', { kind: 'tag', remove: ['Visible label'] })],
		() => ['/mcp', use('set_weekly_change', { note: 'Changed' })]
	],
	'POST /settings/keys?/create': [
		() => ['/settings/keys?/create', { name: 'Changed', habits: 'log' }]
	],
	'POST /settings/keys?/revoke': [({ key }) => ['/settings/keys?/revoke', { key }]],
	'POST /settings/invitations?/create': [() => ['/settings/invitations?/create', {}]],
	'POST /settings/invitations?/cancel': [
		({ invitation }) => ['/settings/invitations?/cancel', { invitation }]
	],
	'POST /settings/delete?/delete': [() => ['/settings/delete?/delete', { password }]],
	'POST /settings?/setScoreSet': [() => ['/settings?/setScoreSet', { set: 'blue' }]],
	'POST /settings?/setTimeZone': [
		() => ['/settings?/setTimeZone', { timeZone: 'Pacific/Kiritimati' }]
	],
	'POST /trackers?/archive': [({ budget }) => ['/trackers?/archive', { tracker: budget }]],
	'POST /trackers?/restore': [({ archived }) => ['/trackers?/restore', { tracker: archived }]],
	'POST /trackers?/delete': [({ budget }) => ['/trackers?/delete', { tracker: budget }]],
	'POST /trackers?/create': [
		() => ['/trackers?/create', { kind: 'habit', name: 'Changed', period: 'day', amount: 1 }]
	],
	'POST /trackers/[id]?/save': [
		({ budget }) => [`/trackers/${budget}?/save`, { name: 'Changed', amount: 7, everyDay: 'on' }],
		// Someone else's step, sent with one's own goal.
		({ openStep }, { goal }) => [
			`/trackers/${goal}?/save`,
			{ name: 'Visible goal', [`step-${openStep}`]: 'Changed' }
		]
	]
};

/** These only change the browser that asks. */
const thisBrowser: Record<string, (other: string) => [string, Record<string, string>]> = {
	'POST /login': (other) => ['/login', { username: other, password: 'a wrong password' }],
	'POST /login/forgotten?/ask': () => ['/login/forgotten?/ask', {}],
	'POST /login/forgotten?/choose': (other) => [
		'/login/forgotten?/choose',
		{ code: 'AAAA-AAAA-AAAA', username: other, password, again: password }
	],
	'POST /invite/[token]': (other) => ['/invite/made-up', { username: other, password }],
	'POST /setup': (other) => ['/setup', { username: other, password: 'a wrong password' }],
	'POST /theme': () => ['/theme', { theme: 'dark' }],
	'POST /logout': () => ['/logout', {}]
};

test.skip(({ viewport }) => viewport?.width === 375, 'The answers don’t depend on the screen.');

test('no page shows anything of another person', async ({ playwright, baseURL }) => {
	const me = await signIn(playwright, baseURL!);
	const own = fill(me.username, 'Visible');
	// With no data of their own, nothing can hide what belongs to someone else.
	const newcomer = await signIn(playwright, baseURL!);
	const read = async ({ username, request: asker }: typeof me, ids: Ids) => {
		const [newest] = activityOf(username);
		const answers: Record<string, string> = {};
		for (const [route, addresses] of Object.entries(pages)) {
			for (const address of addresses(ids)) {
				const answer = await asker.get(address, { maxRedirects: 0 });
				let text = withoutRequestId(await answer.text());
				// Settings says what time it is, which is another time when it's read again.
				if (address === '/settings') text = text.replaceAll(/\d\d:\d\d|\d{13}/g, '');
				answers[`${route} ${address}`] = `${answer.status()} ${text}`;
			}
		}
		// Reading was recorded too. Without those entries, the next time has to give exactly the same.
		using db = openDatabase(databasePath);
		db.prepare('DELETE FROM activity WHERE user_id = ? AND id > ?').run(
			findLogin(db, username)!.id,
			newest?.id ?? 0
		);
		return answers;
	};
	const before = [await read(me, own), await read(newcomer, missing)];

	const other = await signIn(playwright, baseURL!);
	const theirs = fill(other.username, 'Hidden');
	// Their own pages do show it, so looking for it means something.
	for (const [page, answer] of Object.entries(await read(other, theirs))) {
		if (withoutData.some((route) => page.startsWith(route))) continue;
		expect(answer.startsWith('200 '), page).toBe(true);
		expect(answer.includes('Hidden'), page).toBe(true);
	}

	// Not even a count or an average may be different.
	const after = [await read(me, own), await read(newcomer, missing)];
	for (const [i, answers] of before.entries()) {
		for (const page of Object.keys(answers)) {
			expect(after[i][page] === answers[page], page).toBe(true);
		}
	}
	for (const [page, answer] of Object.entries(after[1])) {
		expect(/Visible|Hidden/.test(answer), page).toBe(false);
	}

	const [absent, refused] = [
		pages['GET /trackers/[id]'](missing),
		pages['GET /trackers/[id]'](theirs)
	];
	for (const [i, address] of refused.entries()) {
		const answer = await me.request.get(address);
		const same = await me.request.get(absent[i]);
		expect(answer.status()).toBe(404);
		expect(await textOf(answer)).toBe(await textOf(same));
	}
});

for (const [action, attempts] of Object.entries(actions)) {
	for (const [i, attempt] of attempts.entries()) {
		test(`${action} can’t change another person’s data (${i + 1})`, async ({
			playwright,
			baseURL
		}) => {
			const me = await signIn(playwright, baseURL!);
			const other = await signIn(playwright, baseURL!);
			const own = fill(me.username, 'Visible');
			const theirs = fill(other.username, 'Hidden');
			const mineBefore = everything(me.username);
			const theirsBefore = everything(other.username);
			const activityBefore = activityOf(other.username);
			const usesIds =
				JSON.stringify(attempt(theirs, own)) !== JSON.stringify(attempt(missing, own));

			const absent = await post(me.request, baseURL!, ...attempt(missing, own));
			if (usesIds) {
				expect(await post(me.request, baseURL!, ...attempt(theirs, own))).toEqual(absent);
				expect(everything(me.username)).toEqual(mineBefore);
				// What was refused is recorded, but not what it's called.
				expect(JSON.stringify(activityOf(me.username))).not.toContain('Hidden');
			}
			expect(everything(other.username)).toEqual(theirsBefore);

			// The same request does work with one's own data, so it wasn't refused for another reason.
			await post(me.request, baseURL!, ...attempt(own, own));
			expect(everything(me.username)).not.toEqual(mineBefore);
			expect(everything(other.username)).toEqual(theirsBefore);
			expect(activityOf(other.username)).toEqual(activityBefore);
		});
	}
}

test('logging in, logging out and colours leave other people alone', async ({
	playwright,
	baseURL
}) => {
	const me = await signIn(playwright, baseURL!);
	const other = await signIn(playwright, baseURL!);
	fill(other.username, 'Hidden');
	const before = everything(other.username);
	const read = async () => withoutRequestId(await (await other.request.get('/')).text());
	const page = await read();

	for (const attempt of Object.values(thisBrowser)) {
		await post(me.request, baseURL!, ...attempt(other.username));
	}
	expect(everything(other.username)).toEqual(before);
	expect(await read()).toBe(page);
});

test('every route and action is in a list above', async () => {
	const found: string[] = [];
	for (const file of globSync('src/routes/**/{+page.svelte,+page.server.ts,+server.ts}')) {
		const route = dirname(file).replace(/^src\/routes|\/\(\w+\)/g, '') || '/';
		if (file.endsWith('+page.svelte')) {
			found.push(`GET ${route}`);
			continue;
		}
		const module = (await import(resolve(file))) as Record<string, unknown>;
		if (file.endsWith('+server.ts')) {
			for (const method of Object.keys(module)) found.push(`${method} ${route}`);
		}
		for (const name of Object.keys(module.actions ?? {})) {
			found.push(`POST ${route}${name === 'default' ? '' : `?/${name}`}`);
		}
	}
	const listed = [pages, actions, thisBrowser].flatMap((list) => Object.keys(list));
	expect(listed.sort()).toEqual(found.sort());
});

/** A new person, and requests with their session and with a key that can do everything. */
async function signIn({ request }: PlaywrightWorkerArgs['playwright'], baseURL: string) {
	const username = addPerson();
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	const access: Access = {
		...{ habits: 'delete', budgets: 'delete', mood: 'delete', notes: 'delete' },
		...{ todos: 'change', suggestions: 'log' }
	};
	const key = createKey(db, id, 'Test', access);
	// Now, so that using it later in the test doesn't change when it was last used.
	useKey(db, key, new Date());
	const authorization = `Bearer ${key}`;
	const context = await request.newContext({ baseURL, extraHTTPHeaders: { authorization } });
	await post(context, baseURL, '/login', { username, password });
	return { username, request: context };
}

/** Sends a form like the app does, or JSON to the API, and returns the answer. */
async function post(
	request: APIRequestContext,
	baseURL: string,
	...[address, form]: ReturnType<Attempt>
) {
	const forKeys = /^\/(api|mcp)/.test(address);
	const answer = await request.post(address, {
		...(forKeys ? { data: form } : { form: form as Form }),
		headers: {
			origin: baseURL,
			accept: `application/json${address === '/mcp' ? ', text/event-stream' : ''}`,
			'x-sveltekit-action': 'true'
		},
		maxRedirects: 0
	});
	return { status: answer.status(), body: await textOf(answer) };
}

/** A page has another one each time, to recognise a form that's sent twice. */
const withoutRequestId = (text: string) =>
	text.replaceAll(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/g, '');

/** Answers repeat the address that was asked for, so its id is left out to compare them. */
const textOf = async (answer: APIResponse) =>
	withoutRequestId(await answer.text()).replaceAll(/\/(trackers|todos|log)\/\d+/g, '/$1/(id)');

/** Gives a person some of everything. Every name and text starts with `word`. */
function fill(username: string, word: string): Ids {
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	const start = '2026-07-06';
	const common = { unit: '', period: null, dueDay: null, missingIsZero: false };
	const budget = createTracker(
		db,
		id,
		{ ...common, name: `${word} budget`, rule: 'under', period: 'week', amount: 9000 },
		start
	);
	const habit = createTracker(
		db,
		id,
		{ ...common, name: `${word} habit`, rule: 'at_least', period: 'day', amount: 1 },
		start
	);
	const archived = createTracker(
		db,
		id,
		{ ...common, name: `${word} old habit`, rule: 'at_least', period: 'day', amount: 1 },
		start
	);
	const goal = createTracker(
		db,
		id,
		{ ...common, name: `${word} goal`, rule: 'reach', steps: [`${word} one`, `${word} two`] },
		start
	);
	const savings = createTracker(
		db,
		id,
		{ ...common, name: `${word} savings`, rule: 'reach', amount: 9000 },
		start
	);
	const fallen = createTracker(
		db,
		id,
		{ ...common, name: `${word} fallen goal`, rule: 'reach', dueDay: day, steps: ['One'] },
		start
	);
	// So that there's room for another goal.
	archiveTracker(db, id, fallen, day);
	const [todo, doneTodo, waiting] = ['to-do', 'finished to-do', 'waiting'].map((name) =>
		createTodo(db, id, { name: `${word} ${name}`, dueDay: null, minutes: null }, start)
	);
	finishTodo(db, id, doneTodo, day);
	moveTodo(db, id, waiting, true);
	addLogEntry(db, id, day, { kind: 'note', text: `${word} entry` }, new Date());
	addLogTodo(db, id, day, `${word} to-do from the log`, day, new Date());
	const [entry] = listLog(db, id, day, day);
	const idea = { name: `${word} idea`, reason: `${word} reason`, slot: null, todoId: null };
	const now = new Date().toISOString().slice(0, 10);
	const suggestion = createSuggestion(db, id, now, idea);
	const reminder = createSuggestion(db, id, now, { ...idea, todoId: waiting });
	changeEntry(db, id, budget, day, () => 4321);
	changeEntry(db, id, habit, day, () => 1);
	archiveTracker(db, id, archived, '2026-07-10');
	const [finished, open] = listTrackers(db, id).find((tracker) => tracker.id === goal)!.steps;
	changeStep(db, id, finished.id, null, day);

	const added = { names: new Map<number, string>(), added: [`${word} label`] };
	changeLabels(db, id, 'feeling', added);
	changeLabels(db, id, 'tag', added);
	setMood(db, id, day, {
		value: 3,
		note: `${word} note`,
		feelings: [`${word} label`],
		tags: [`${word} label`]
	});
	setWeeklyChange(db, id, start, `${word} change`);
	const tag = listLabels(db, id, 'tag').find(({ name }) => name === `${word} label`)!;
	createInvitation(db, id, new Date());
	const [invitation] = listInvitations(db, id, new Date());
	createKey(db, id, `${word} key`, {
		habits: 'read',
		budgets: 'none',
		mood: 'none',
		notes: 'none'
	});
	const key = listKeys(db, id).at(-1)!;
	const activity = { keyName: 'Test', action: 'log_amount', about: `${word} budget` } as const;
	addActivity(db, id, { ...activity, outcome: 'change', changes: [] }, new Date());
	return {
		habit,
		budget,
		archived,
		goal,
		savings,
		fallen,
		todo,
		doneTodo,
		waiting,
		suggestion,
		reminder,
		entry: entry.id,
		openStep: open.id,
		finishedStep: finished.id,
		tag: tag.id,
		key: key.id,
		invitation: invitation.id
	};
}

/** Not part of everything a person has, because it also grows when nothing else changes. */
function activityOf(username: string) {
	using db = openDatabase(databasePath);
	return listActivity(db, findLogin(db, username)!.id);
}

/** All a person has. If a new kind of data is missing here, the test of the action that changes it fails. */
function everything(username: string) {
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	return {
		settings: db.prepare('SELECT time_zone, score_set FROM user WHERE id = ?').get(id),
		trackers: listTrackers(db, id),
		entries: listEntries(db, id, '9999-12-31'),
		moods: listMoods(db, id, '0000-01-01', '9999-12-31'),
		feelings: listLabels(db, id, 'feeling'),
		tags: listLabels(db, id, 'tag'),
		weeklyChange: getWeeklyChange(db, id, '9999-12-31'),
		keys: listKeys(db, id),
		invitations: listInvitations(db, id, new Date()),
		todos: listTodos(db, id, day),
		log: listLog(db, id, '0000-01-01', '9999-12-31'),
		suggestions: listSuggestions(db, id, new Date().toISOString().slice(0, 10)),
		postponed: listPostponed(db, id, new Date().toISOString().slice(0, 10))
	};
}
