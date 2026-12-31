import { expect, test, type Browser } from '@playwright/test';
import { startEmpty } from './empty-app.ts';
import { password } from './person.ts';

const better = 'another invented one';

async function chooseNew(browser: Browser, port: number, javaScriptEnabled: boolean) {
	const { address, lastCode, log, stop } = await startEmpty(port);
	const context = await browser.newContext({ baseURL: address, javaScriptEnabled });
	try {
		const headers = { origin: address, accept: 'text/html' };
		const form = { username: 'robin', password, again: password, timeZone: 'UTC' };
		// Nobody has an account yet, so there's no password to forget.
		const page = await context.newPage();
		await page.goto('/login/forgotten');
		await expect(page).toHaveURL('/setup');
		const first = lastCode();
		await context.request.post('/setup', { form: { ...form, code: first }, headers });
		await page.goto('/login/forgotten');
		await expect(page).toHaveURL('/');
		await context.clearCookies();

		await page.goto('/login');
		await page.getByRole('link', { name: 'Forgot your password?' }).click();
		const choose = async (code: string, username: string) => {
			await page.getByLabel('Code from the logs').fill(code);
			await page.getByLabel('Username').fill(username);
			await page.getByLabel('New password', { exact: true }).fill(better);
			await page.getByLabel('New password again').fill(better);
			await page.getByRole('button', { name: 'Save and log in' }).click();
		};
		// The code for the first account is no use here, and only opening the page writes none.
		await choose(first, 'robin');
		await expect(page.getByRole('alert')).toContainText('That code doesn’t work');
		expect(lastCode()).toBe(first);

		for (let i = 0; i < 2; i++) {
			await page.getByRole('button', { name: 'Write a code to the logs' }).click();
			await expect(page.getByRole('status')).toContainText('There’s a code in the logs');
			await page.reload();
		}
		await expect.poll(lastCode).not.toBe(first);
		expect(log().match(/Someone forgot their password/g)).toHaveLength(1);
		expect(log()).toContain('have an account: robin.');
		await expect(page.getByText('robin')).toHaveCount(0);
		const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
		expect(scrollWidth).toBe(clientWidth);

		await choose(lastCode(), 'sam');
		await expect(page.getByRole('alert')).toContainText('Nobody has that username');
		await choose(lastCode(), 'robin');
		await expect(page).toHaveURL('/');
		await page.goto('/settings');
		await expect(page.getByText('Signed in as robin')).toBeVisible();
	} finally {
		await context.close();
		await stop();
	}
}

for (const [i, javaScript] of [true, false].entries()) {
	test(`a forgotten password can be replaced with a code from the logs, with JavaScript: ${javaScript}`, async ({
		browser
	}, { project }) => {
		test.setTimeout(60_000);
		await chooseNew(browser, (project.name === 'phone' ? 4186 : 4184) + i, javaScript);
	});
}
