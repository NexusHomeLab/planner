import { expect, test } from '@playwright/test';
import { createKey } from '../src/lib/server/db/api-key.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { listTrackers } from '../src/lib/server/db/tracker.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, databasePath, logIn } from './person.ts';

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
	for (const address of ['/', '/progress', '/trackers']) {
		const answer = await app.get(address, { headers, maxRedirects: 0 });
		expect(answer.headers().location).toBe('/login');
	}
	const form = { kind: 'habit', name: 'Another', period: 'day', amount: 1 };
	const created = await app.post('/trackers', { headers, form, maxRedirects: 0 });
	expect(await created.json()).toMatchObject({ type: 'redirect', location: '/login' });
	expect(listTrackers(db, id)).toEqual([]);

	// There is nothing to read yet, so a key that works gets "not found".
	expect((await app.get('/api/nothing', { headers })).status()).toBe(404);
	for (const address of ['/api/nothing', '/api', '/mcp']) {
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
