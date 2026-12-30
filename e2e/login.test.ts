import { expect, test } from '@playwright/test';
import { addPerson, logIn, password } from './person.ts';

test('every address except login needs a session', async ({ page, request, baseURL }) => {
	await page.goto('/');
	await expect(page).toHaveURL('/login');
	for (const address of ['/', '/no-such-page', '/__data.json']) {
		const response = await request.get(address, { maxRedirects: 0 });
		const place = response.headers().location ?? ((await response.json()) as object);
		expect(['/login', { type: 'redirect', status: 303, location: '/login' }]).toContainEqual(place);
	}
	const logout = await request.post('/logout', { maxRedirects: 0, headers: { origin: baseURL! } });
	expect(logout.headers().location).toBe('/login');
});

test('the cookie has its own name and can’t be read by scripts', async ({ page, context }) => {
	await logIn(page, addPerson());
	expect(await context.cookies()).toMatchObject([
		{ name: 'planner_session', httpOnly: true, sameSite: 'Lax', path: '/' }
	]);
});

test('logging out ends the session on the server', async ({ page, context }) => {
	const username = addPerson();
	await logIn(page, username);
	const cookies = await context.cookies();
	await page.goto('/settings');
	await page.getByRole('button', { name: `Log out ${username}` }).click();
	await expect(page).toHaveURL('/login');
	expect(await context.cookies()).toEqual([]);

	await page.goBack();
	await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();

	// Someone who kept a copy of the cookie is out as well.
	await context.addCookies(cookies);
	await page.goto('/');
	await expect(page).toHaveURL('/login');
});

test('wrong passwords are refused and then slowed down', async ({ page }) => {
	const username = addPerson();
	await page.goto('/login');
	await page.getByLabel('Username').fill(username);
	for (let i = 0; i < 5; i++) {
		await page.getByLabel('Password').fill('a wrong password');
		await page.getByRole('button', { name: 'Log in' }).click();
		await expect(page.getByLabel('Password')).toHaveValue('');
		await expect(page.getByLabel('Username')).toHaveValue(username);
		await expect(page.getByRole('alert')).toContainText('don’t match');
	}
	// On a slow machine a wait may be over before the next try, but each one is longer.
	await expect(async () => {
		await page.getByLabel('Password').fill('a wrong password');
		await page.getByRole('button', { name: 'Log in' }).click();
		await expect(page.getByRole('alert')).toContainText(/Try again in \d+ second/, {
			timeout: 500
		});
	}).toPass();
});

test('what’s typed before the page’s JavaScript starts stays', async ({ page }) => {
	const username = addPerson();
	const scripts = Promise.withResolvers<void>();
	await page.route('**/*.js', async (route) => {
		await scripts.promise;
		await route.continue();
	});
	await page.goto('/login', { waitUntil: 'commit' });
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password').fill(password);

	// SvelteKit adds this element once the page has started.
	const started = page.locator('#svelte-announcer');
	await expect(started).toHaveCount(0);
	scripts.resolve();
	await expect(started).toHaveCount(1);
	await expect(page.getByLabel('Username')).toHaveValue(username);
	await expect(page.getByLabel('Password')).toHaveValue(password);
	await page.getByRole('button', { name: 'Log in' }).click();
	await page.waitForURL('/');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('logging in and out works', async ({ page }) => {
		const username = addPerson();
		await logIn(page, username);
		await page.goto('/settings');
		await page.getByRole('button', { name: `Log out ${username}` }).click();
		await expect(page).toHaveURL('/login');
	});
});
