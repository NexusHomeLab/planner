import { expect, test, type Page } from '@playwright/test';
import { createKey, listKeys } from '../src/lib/server/db/api-key.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { listTrackers } from '../src/lib/server/db/tracker.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, databasePath, logIn } from './person.ts';

async function createOnPage(page: Page, name: string): Promise<string> {
	await page.goto('/settings/keys');
	await page.getByLabel('Name').fill(name);
	await page.getByLabel('Habits and goals').selectOption('Read and log');
	await page.getByLabel('Budgets').selectOption('Read');
	await page.getByLabel('To-dos').selectOption('Read, log and change');
	await page.getByRole('button', { name: 'Create key' }).click();
	return page.locator('code').innerText();
}

test('a key is shown once, works, and stops working when it’s revoked', async ({
	page,
	playwright,
	baseURL
}) => {
	await logIn(page, addPerson());
	await page.getByRole('link', { name: 'Settings' }).click();
	await page.getByRole('link', { name: 'Access keys' }).click();
	for (const part of [
		'Habits and goals',
		'Budgets',
		'Mood',
		'Written notes',
		'To-dos',
		'Suggestions'
	]) {
		await expect(page.getByLabel(part)).toHaveValue('none');
	}
	const key = await createOnPage(page, 'Phone');
	await expect(page.getByRole('listitem')).toContainText('Never used');
	await expect(page.getByRole('definition')).toHaveText([
		'Read and log',
		'Read',
		'Read, log and change'
	]);
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBe(page.viewportSize()!.width);
	await page.goto('/settings/keys');
	expect(await page.content()).not.toContain(key);

	// A key that works gets "not found" there, and one that doesn't a 401.
	const app = await playwright.request.newContext({ baseURL });
	const headers = { authorization: `Bearer ${key}` };
	expect((await app.get('/api/nothing', { headers })).status()).toBe(404);
	await page.reload();
	await expect(page.getByRole('listitem')).toContainText(/Last used .*\d/);

	await page.getByText('Revoke', { exact: true }).click();
	await page.getByRole('button', { name: 'Revoke Phone' }).click();
	await expect(page.getByRole('alert')).toContainText('no longer works');
	await expect(page.getByRole('listitem')).toHaveCount(0);
	expect((await app.get('/api/nothing', { headers })).status()).toBe(401);
});

test('a level that a part doesn’t have gives no access', async ({ page }) => {
	const username = addPerson();
	await logIn(page, username);
	const { origin } = new URL(page.url());
	const create = (form: Record<string, string>) =>
		page.request.post('/settings/keys?/create', {
			form: { name: 'Forged', ...form },
			headers: { origin, accept: 'text/html' }
		});
	expect((await create({ todos: 'delete' })).status()).toBe(400);
	expect((await create({ habits: 'read', todos: 'delete' })).status()).toBe(200);
	using db = openDatabase(databasePath);
	const [key, ...others] = listKeys(db, findLogin(db, username)!.id);
	expect(others).toEqual([]);
	expect(key.access).toMatchObject({ habits: 'read', todos: 'none' });
});

test('a key can’t open pages, and a login can’t use the API', async ({
	page,
	playwright,
	baseURL
}) => {
	const username = addPerson();
	await logIn(page, username);
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	const key = createKey(db, id, 'Phone', {
		habits: 'log',
		budgets: 'none',
		mood: 'none',
		notes: 'none'
	});
	const app = await playwright.request.newContext({ baseURL });
	const headers = { authorization: `Bearer ${key}`, origin: baseURL! };
	for (const address of ['/', '/progress', '/settings/keys', '/trackers']) {
		const answer = await app.get(address, { headers, maxRedirects: 0 });
		expect(answer.headers().location).toBe('/login');
	}
	const form = { kind: 'habit', name: 'Another', period: 'day', amount: 1 };
	const created = await app.post('/trackers', { headers, form, maxRedirects: 0 });
	expect(await created.json()).toMatchObject({ type: 'redirect', location: '/login' });
	expect(listTrackers(db, id)).toEqual([]);

	const nothing = await app.get('/api/nothing', { headers });
	expect(nothing.status()).toBe(404);
	expect(await nothing.json()).toEqual({ message: 'There is no such address.' });
	for (const address of ['/api/nothing', '/api/day', '/api', '/mcp']) {
		for (const answer of [
			await page.request.get(address, { maxRedirects: 0 }),
			await app.get(address, { maxRedirects: 0, headers: { authorization: 'Bearer pillar_wrong' } })
		]) {
			expect(answer.status()).toBe(401);
			expect(answer.headers()['www-authenticate']).toBe('Bearer');
			expect(await answer.json()).toEqual({ message: 'This needs an access key that works.' });
		}
	}
});

test('a key needs something to read', async ({ page }) => {
	await logIn(page, addPerson());
	await page.goto('/settings/keys');
	await page.getByLabel('Name').fill('Phone');
	await page.getByRole('button', { name: 'Create key' }).click();
	await expect(page.getByRole('alert')).toContainText('at least one');
	await expect(page.getByLabel('Name')).toHaveValue('Phone');
	await expect(page.getByRole('heading', { name: 'Your keys' })).toHaveCount(0);
});

test('a key with a missing or long name or an unknown permission is refused', async ({
	page,
	baseURL
}) => {
	await logIn(page, addPerson());
	const create = async (form: Record<string, string>) => {
		const headers = { origin: baseURL!, accept: 'application/json' };
		const answer = await page.request.post('/settings/keys?/create', { form, headers });
		return (await answer.json()) as object;
	};
	for (const [name, habits] of [
		['', 'read'],
		['x'.repeat(31), 'read'],
		['Phone', 'everything']
	]) {
		expect(await create({ name, habits })).toMatchObject({ type: 'failure', status: 400 });
	}
	const mixed = { name: 'x'.repeat(30), habits: 'read', mood: 'everything' };
	expect(await create(mixed)).toMatchObject({ type: 'success' });
	await page.goto('/settings/keys');
	await expect(page.getByRole('listitem')).toHaveCount(1);
	await expect(page.getByRole('definition')).toHaveText(['Read']);
});

test('every part has every level, and a key can only do what it was given', async ({
	page,
	request
}) => {
	await logIn(page, addPerson());
	await page.goto('/settings/keys');
	const levels = ['No access', 'Read', 'Read and log'];
	levels.push('Read, log and change', 'Read, log, change and delete');
	for (const part of ['Habits and goals', 'Budgets', 'Mood', 'Written notes']) {
		await expect(page.getByLabel(part)).toHaveValue('none');
		await expect(page.getByLabel(part).getByRole('option')).toHaveText(levels);
		await expect(page.getByLabel(part)).toHaveAccessibleDescription(/aren’t asked/);
	}
	await page.getByLabel('Name').fill('Assistant');
	await page.getByLabel('Budgets').selectOption('Read, log and change');
	await page.getByRole('button', { name: 'Create key' }).click();
	await expect(page.getByRole('definition')).toHaveText(['Read, log and change']);

	const headers = { authorization: `Bearer ${await page.locator('code').innerText()}` };
	const create = async (kind: string) => {
		const data = { kind, name: 'Snacks', period: 'day', target: 2 };
		return (await request.post('/api/trackers', { headers, data })).status();
	};
	expect([await create('budget'), await create('habit')]).toEqual([200, 403]);

	await page.getByLabel('Name').fill('Moods');
	await page.getByLabel('Mood').selectOption('Read, log, change and delete');
	await page.getByLabel('Written notes').selectOption('Read, log and change');
	await page.getByRole('button', { name: 'Create key' }).click();
	await expect(
		page.getByRole('listitem').filter({ hasText: 'Moods' }).getByRole('definition')
	).toHaveText(['Read, log, change and delete', 'Read, log and change']);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('a key can be created and revoked', async ({ page }) => {
		await logIn(page, addPerson());
		expect(await createOnPage(page, 'Phone')).toMatch(/^pillar_/);
		await page.getByText('Revoke', { exact: true }).click();
		await page.getByRole('button', { name: 'Revoke Phone' }).click();
		await expect(page.getByRole('listitem')).toHaveCount(0);
	});
});
