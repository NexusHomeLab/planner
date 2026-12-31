import { expect, test } from '@playwright/test';
import type { Access } from '../src/lib/access.ts';
import { addDays, localDay } from '../src/lib/day.ts';
import { listActivity } from '../src/lib/server/db/activity.ts';
import { createKey } from '../src/lib/server/db/api-key.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { listTrackers } from '../src/lib/server/db/tracker.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addEntries, addMoods, addPerson, addTrackers, databasePath, logIn } from './person.ts';

const all: Access = { habits: 'read', budgets: 'read', mood: 'read', notes: 'read' };

function headersFor(username: string, access = all) {
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	return { authorization: `Bearer ${createKey(db, id, 'Test', access)}` };
}

interface Compared {
	value: number | null;
	change: number | null;
}
interface Progress {
	habitsDone: Compared;
	withinBudget: Compared;
	mood: { average: Compared; checkedIn: Compared; counts: number[] };
	habits: { name: string; value: number; amounts: { average: { logged: number } } | null }[];
	budgets: { name: string; total: number }[];
	goals: { name: string; reached: number; target: number }[];
}

const percent = (value: number | null) => `${Math.round(value! * 100)}%`;

test('Progress and the API show the same numbers', async ({ page, request }) => {
	const username = addPerson();
	const common = { unit: '', dueDay: null, missingIsZero: false };
	addTrackers(username, [
		{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 },
		{ ...common, name: 'Coffees', rule: 'under', period: 'day', amount: 4 },
		{ ...common, name: 'Read', unit: 'pages', rule: 'at_least', period: 'day', amount: 5 },
		{ ...common, name: 'Guitar', rule: 'reach', period: null, amount: 200 }
	]);
	const days = Array.from({ length: 80 }, (_, i) => addDays('2026-07-06', i));
	/** Every day except one in `every`. */
	const allBut = (every: number, amount: (i: number) => number) =>
		days.flatMap((day, i): [string, number][] => (i % every ? [[day, amount(i)]] : []));
	addEntries(
		username,
		'Stretch',
		allBut(3, () => 1)
	);
	addEntries(
		username,
		'Coffees',
		allBut(4, (i) => (i % 7) + 0.5)
	);
	addEntries(
		username,
		'Read',
		allBut(4, (i) => i % 7)
	);
	addEntries(
		username,
		'Guitar',
		allBut(5, () => 1)
	);
	addMoods(
		username,
		allBut(6, (i) => (i % 10) + 1)
	);
	await logIn(page, username);
	const headers = headersFor(username);
	const card = (name: string) =>
		page.locator('section').filter({ has: page.getByRole('heading', { name, exact: true }) });

	for (const by of ['week', 'month', 'year']) {
		const query = `by=${by}&day=2026-08-19`;
		await page.goto(`/progress?${query}`);
		const answer = await request.get(`/api/progress?${query}`, { headers });
		const numbers = (await answer.json()) as Progress;

		await expect(card('Habits done')).toContainText(percent(numbers.habitsDone.value));
		await expect(card('Within budget')).toContainText(percent(numbers.withinBudget.value));
		await expect(card('Average mood')).toContainText(numbers.mood.average.value!.toFixed(1));
		await expect(card('Days checked in')).toContainText(percent(numbers.mood.checkedIn.value));
		await expect(card('Habits')).toContainText(percent(numbers.habits[0].value));
		expect(numbers.habits[0].amounts).toBeNull();
		const pages = Math.round(numbers.habits[1].amounts!.average.logged * 10) / 10;
		await expect(card('Average amounts')).toContainText(`${pages} pages a day`);
		await expect(card('Budgets')).toContainText(`limit 4, ${numbers.budgets[0].total} in total`);
		const [{ reached, target }] = numbers.goals;
		await expect(card('Goals')).toContainText(`${reached} of ${target}`);
	}
});

test('a day and trackers can be read, and wrong questions are explained', async ({ request }) => {
	const username = addPerson('Pacific/Kiritimati');
	addTrackers(username, [
		{
			...{ name: 'Water', unit: 'glasses', rule: 'at_least', period: 'day', amount: 8 },
			...{ dueDay: null, missingIsZero: false }
		}
	]);
	addEntries(username, 'Water', [['2026-07-08', 9]]);
	const headers = headersFor(username, { ...all, budgets: 'none', mood: 'none', notes: 'none' });
	const get = async (address: string) => {
		const answer = await request.get(address, { headers });
		return [answer.status(), await answer.json()] as [number, Record<string, unknown>];
	};

	const today = localDay(new Date(), 'Pacific/Kiritimati');
	expect(await get('/api/trackers')).toMatchObject([
		200,
		{ today, trackers: [{ kind: 'habit', name: 'Water', unit: 'glasses', target: 8 }] }
	]);
	expect((await get('/api/day'))[1]).toMatchObject({ day: today, trackers: [{ amount: null }] });
	const [status, day] = await get('/api/day?day=2026-07-08');
	expect(status).toBe(200);
	expect(day).toMatchObject({
		trackers: [{ amount: 9, target: 8, done: true, streak: { current: 1 } }]
	});
	expect(Object.keys(day)).toEqual(['day', 'trackers']);

	expect(await get('/api/progress?by=decade')).toEqual([
		400,
		expect.objectContaining({ message: '“by” is week, month or year.' })
	]);
	for (const wrong of ['2999-01-01', '2026-02-30', 'x']) {
		expect((await get(`/api/day?day=${wrong}`))[0]).toBe(404);
		expect((await get(`/api/progress?day=${wrong}`))[0]).toBe(404);
	}
	expect((await request.post('/api/day', { headers, data: {} })).status()).toBe(405);
});

test('what’s logged shows on Today, and a wrong request is explained', async ({
	page,
	request
}) => {
	const username = addPerson();
	addTrackers(username, [
		{
			...{ name: 'Water', unit: 'glasses', rule: 'at_least', period: 'day', amount: 8 },
			...{ dueDay: null, missingIsZero: false }
		}
	]);
	const headers = headersFor(username, {
		habits: 'log',
		budgets: 'none',
		mood: 'log',
		notes: 'log'
	});
	const trackers = await request.get('/api/trackers', { headers });
	const [{ id }] = ((await trackers.json()) as { trackers: { id: number }[] }).trackers;
	const log = async (what: string, data: object | string) => {
		const answer = await request.post(`/api/log/${what}`, { headers, data });
		return [answer.status(), await answer.json()] as [number, object];
	};
	expect(await log('amount', { tracker: id, add: 5 })).toMatchObject([200, { after: 5 }]);
	const mood = { value: 7, feelings: ['Calm'], note: 'A walk after work' };
	expect(await log('mood', mood)).toMatchObject([200, { before: null, after: mood }]);

	await logIn(page, username);
	await expect(page.locator('main')).toContainText('5 of 8 glasses');
	await expect(page.locator('[name=note]')).toHaveValue('A walk after work');

	expect(await log('amount', { tracker: id, set: -1 })).toMatchObject([
		400,
		{ message: 'Enter an amount as a number.' }
	]);
	for (const data of ['[]', 'not json', '5']) {
		expect(await log('amount', data)).toMatchObject([400, { message: 'Send a JSON object.' }]);
	}
	expect((await request.get('/api/progress?by=decade', { headers })).status()).toBe(400);

	using db = openDatabase(databasePath);
	const day = localDay(new Date(), 'UTC');
	const wrong = { action: 'log_amount', outcome: 'refused', reason: 'Send a JSON object.' };
	expect(listActivity(db, findLogin(db, username)!.id)).toMatchObject([
		{ action: 'read_progress', outcome: 'refused', sent: 'by: "decade"' },
		...[wrong, wrong, wrong],
		{ ...{ action: 'log_amount', about: 'Water', day }, sent: `tracker: ${id}, set: -1` },
		{ action: 'log_mood', outcome: 'change', day, note: true },
		{
			...{ keyName: 'Test', action: 'log_amount', outcome: 'change', about: 'Water', day },
			changes: [{ field: 'amount', before: null, after: '5 glasses' }]
		},
		{ action: 'list_trackers', outcome: 'read' }
	]);
});

test('each level can do what the ones before it can', async ({ request }) => {
	const username = addPerson();
	const water = { name: 'Water', unit: '', rule: 'at_least', period: 'day' } as const;
	addTrackers(username, [{ ...water, amount: 8, dueDay: null, missingIsZero: false }]);
	using db = openDatabase(databasePath);
	const [{ id: tracker }] = listTrackers(db, findLogin(db, username)!.id);
	const habit = { kind: 'habit', name: 'Stretch', period: 'day', target: 1 };
	for (const [habits, read, log, change, create] of [
		['none', 404, 404, 404, 403],
		['read', 200, 403, 403, 403],
		['log', 200, 200, 403, 403],
		['change', 200, 200, 200, 200]
	] as const) {
		const headers = headersFor(username, { ...all, habits });
		const list = await request.get('/api/trackers', { headers });
		const { trackers } = (await list.json()) as { trackers: object[] };
		expect(trackers, habits).toHaveLength(read === 200 ? 1 : 0);
		for (const [address, data, status] of [
			['log/amount', { tracker, add: 1 }, log],
			['trackers/edit', { tracker, target: 6 }, change],
			['trackers/archive', { tracker, archived: true }, change],
			['trackers', habit, create]
		] as const) {
			const answer = await request.post(`/api/${address}`, { headers, data });
			expect(answer.status(), `${habits} ${address}`).toBe(status);
		}
	}
});

test('an amount says which key it’s from, and a correction stays', async ({ page, request }) => {
	const username = addPerson();
	const walk = { name: 'Walk', unit: 'steps', rule: 'at_least', period: 'day' } as const;
	addTrackers(username, [{ ...walk, dueDay: null, missingIsZero: false, amount: 10000 }]);
	const headers = headersFor(username, { ...all, habits: 'log' });
	const trackers = await request.get('/api/trackers', { headers });
	const [{ id: tracker }] = ((await trackers.json()) as { trackers: { id: number }[] }).trackers;
	const send = async (set: number) => {
		const answer = await request.post('/api/log/amount', { headers, data: { tracker, set } });
		return (await answer.json()) as object;
	};
	await send(4120);

	await logIn(page, username);
	const row = page.locator('.habit').filter({ hasText: 'Walk' });
	await expect(row).toContainText(/from Test at \d+:\d\d/);
	await row.getByLabel('Total for Walk', { exact: true }).fill('5000');
	await row.getByRole('button', { name: 'Save' }).click();
	await expect(row).toContainText('5,000 of 10,000 steps');
	await expect(row).not.toContainText('from Test');
	expect(await send(4300)).toMatchObject({ after: 5000, correctionKept: true });

	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(row).toContainText('from Test');
	expect(await send(4300)).toMatchObject({ before: 4120, after: 4300 });
});
