import { expect, test, type Browser } from '@playwright/test';
import { startEmpty } from './empty-app.ts';
import { password } from './person.ts';

async function createFirst(browser: Browser, port: number, javaScriptEnabled: boolean) {
	const { address, lastCode, stop } = await startEmpty(port);
	const code = lastCode();
	const context = await browser.newContext({ baseURL: address, javaScriptEnabled });
	try {
		const page = await context.newPage();
		// Every page leads to it.
		await page.goto('/progress');
		await expect(page).toHaveURL('/setup');
		const fill = async (typed: string, again: string) => {
			await page.getByLabel('Code from the logs').fill(typed);
			await page.getByLabel('Username').fill('robin');
			await page.getByLabel('Password', { exact: true }).fill(password);
			await page.getByLabel('Password again').fill(again);
			await page.getByLabel('Time zone').selectOption('Europe/Paris');
			await page.getByRole('button', { name: 'Create account' }).click();
		};
		await fill('AAAA-AAAA-AAAA', password);
		await expect(page.getByRole('alert')).toContainText('isn’t the code');
		await expect(page.getByLabel('Username')).toHaveValue('robin');
		await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Paris');
		await fill(code, 'something else');
		await expect(page.getByRole('alert')).toHaveText('The passwords are different.');
		const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
		expect(scrollWidth).toBe(clientWidth);
		await fill(code.toLowerCase(), password);
		await expect(page).toHaveURL('/');
		await page.goto('/settings');
		await expect(page.getByText('Signed in as robin')).toBeVisible();
		await expect(page.getByLabel('Time zone')).toHaveValue('Europe/Paris');

		// Now it's gone, also for someone who still has the code.
		expect((await page.goto('/setup'))!.status()).toBe(404);
		const form = { code, username: 'sam', password, again: password, timeZone: 'UTC' };
		const headers = { origin: address, accept: 'text/html' };
		expect((await page.request.post('/setup', { form, headers })).status()).toBe(404);
		await context.clearCookies();
		await page.goto('/setup');
		await expect(page).toHaveURL('/login');
		const late = await page.request.post('/setup', { form, headers, maxRedirects: 0 });
		expect(late.headers().location).toBe('/login');
	} finally {
		await context.close();
		await stop();
	}
}

for (const [i, javaScript] of [true, false].entries()) {
	test(`the first account needs the code from the logs, with JavaScript: ${javaScript}`, async ({
		browser
	}, { project }) => {
		test.setTimeout(60_000);
		await createFirst(browser, (project.name === 'phone' ? 4182 : 4180) + i, javaScript);
	});
}
