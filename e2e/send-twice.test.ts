import { expect, test, type Page } from '@playwright/test';
import { exportAll } from '../src/lib/server/db/export.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, addTrackers, databasePath, logIn } from './person.ts';

const common = { unit: '', period: null, dueDay: null, missingIsZero: false } as const;

function stored(username: string) {
	using db = openDatabase(databasePath);
	return exportAll(db, findLogin(db, username)!.id);
}

/** As a browser without JavaScript sends a form. */
const headers = (origin: string) => ({ origin, accept: 'text/html' });

/** Each form that adds something: how to fill it in, and the table that gets a row. */
const forms: [name: string, address: string, table: string, fill: (page: Page) => Promise<void>][] =
	[
		['a to-do', '/', 'todo', (page) => page.getByLabel('New to-do').fill('Pack')],
		['a log entry', '/log', 'log_entry', (page) => page.getByLabel('New entry').fill('Rain')],
		[
			...(['a to-do in the log', '/log', 'todo'] as const),
			async (page) => {
				await page.getByLabel('To-do').check();
				await page.getByLabel('New entry').fill('Pack');
			}
		],
		[
			...(['a tracker', '/trackers', 'tracker'] as const),
			async (page) => {
				await page.getByLabel('Name').fill('Stretch');
				await page.getByLabel('Amount').fill('1');
			}
		],
		[
			...(['a key', '/settings/keys', 'api_key'] as const),
			async (page) => {
				await page.getByLabel('Name').fill('Phone');
				await page.getByLabel('Habits and goals').selectOption('log');
			}
		],
		['an invitation', '/settings/invitations', 'invitation', async () => {}]
	];

test('a new step that’s sent twice is added once', async ({ page, baseURL }) => {
	const username = addPerson();
	addTrackers(username, [{ ...common, name: 'Trip', rule: 'reach', steps: ['Book'] }]);
	await logIn(page, username);
	const [{ id }] = stored(username).tracker as { id: number }[];
	await page.goto(`/trackers/${id}`);
	const requestId = await page.locator('[name=requestId]').inputValue();
	const form = { name: 'Trip', steps: 'Pack', requestId };
	for (let i = 0; i < 2; i++) {
		const answer = await page.request.post(`/trackers/${id}?/save`, {
			...{ form, headers: headers(baseURL!), maxRedirects: 0 }
		});
		expect(answer.status()).toBe(303);
	}
	expect(stored(username).tracker_step.map(({ name }) => name)).toEqual(['Book', 'Pack']);
});

for (const [name, address, table, fill] of forms) {
	test(`${name} that’s sent twice is added once`, async ({ page, baseURL }) => {
		const username = addPerson();
		await logIn(page, username);
		await page.goto(address);
		await fill(page);
		const count = stored(username)[table].length;
		// What the page would send, two times. The second is for when the first answer got lost.
		const field = page.locator('form:has([name=requestId])');
		const [action, fields] = await field.evaluate((form: HTMLFormElement) => [
			form.action,
			Object.fromEntries(new FormData(form)) as Record<string, string>
		]);
		const send = () =>
			page.request.post(action, { form: fields, headers: headers(baseURL!), maxRedirects: 0 });
		const first = await send();
		const second = await send();
		expect(second.status()).toBe(first.status());
		expect(stored(username)[table]).toHaveLength(count + 1);

		const secret = /pillar_[\w-]{43}|\/invite\/[\w-]{20,}/;
		if (table === 'api_key' || table === 'invitation') {
			expect(await first.text()).toMatch(secret);
			expect(await second.text()).toContain('already created');
			expect(await second.text()).not.toMatch(secret);
			expect(JSON.stringify(stored(username))).not.toMatch(secret);
		}
	});
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('the same thing on purpose counts twice', async ({ page }) => {
			const username = addPerson();
			addTrackers(username, [{ ...common, name: 'Save', unit: '$', rule: 'reach', amount: 900 }]);
			await logIn(page, username);
			await page.goto('/goals');
			for (const total of ['$200', '$400']) {
				await page.getByLabel('Check in today').fill('+200');
				await page.getByRole('button', { name: 'Save check-in for Save' }).click();
				await expect(page.getByText(`Save: ${total}`)).toBeVisible();
				await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
			}
			await page.goto('/');
			for (const count of [1, 2]) {
				await page.getByLabel('New to-do').fill('Drink water');
				await page.getByRole('button', { name: 'Add', exact: true }).click();
				await expect(page.getByRole('link', { name: 'Drink water' })).toHaveCount(count);
			}
		});
	});
}

test('two quick taps show the key, and add up once', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...common, name: 'Save', unit: '$', rule: 'reach', amount: 900 }]);
	await logIn(page, username);
	await page.goto('/goals');
	await page.getByLabel('Check in today').fill('+200');
	await page.getByRole('button', { name: 'Save check-in for Save' }).dblclick();
	await expect(page.getByText('Save: $200')).toBeVisible();
	expect(stored(username).entry).toMatchObject([{ amount: 200 }]);

	await page.goto('/settings/keys');
	await page.getByLabel('Name').fill('Phone');
	await page.getByLabel('Habits and goals').selectOption('log');
	await page.getByRole('button', { name: 'Create key' }).dblclick();
	await expect(page.getByText(/^pillar_/)).toBeVisible();
	expect(stored(username).api_key).toHaveLength(1);
});
