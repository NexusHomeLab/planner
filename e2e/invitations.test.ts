import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { addPerson, logIn, password } from './person.ts';

for (const javaScriptEnabled of [true, false]) {
	test.describe(`with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('someone creates an account from an invitation', async ({ page, browser, baseURL }) => {
			const inviter = addPerson();
			await logIn(page, inviter);
			await page.goto('/settings');
			await page.getByRole('link', { name: 'Invite someone' }).click();
			await page.getByRole('button', { name: 'Create an invitation' }).click();
			const link = await page.getByRole('main').locator('code').innerText();
			expect(link).toMatch(new RegExp(`^${baseURL}/invite/[\\w-]{43}$`));
			await expect(page.getByRole('listitem').filter({ hasText: 'Works until' })).toHaveCount(1);

			const context = await browser.newContext({ baseURL, javaScriptEnabled });
			const guest = await context.newPage();
			await guest.goto(link);
			const username = `test-${randomUUID().slice(0, 8)}`;
			const create = async (name: string) => {
				await guest.getByLabel('Username').fill(name);
				await guest.getByLabel('Password', { exact: true }).fill(password);
				await guest.getByLabel('Password again').fill(password);
				await guest.getByLabel('Time zone').selectOption('Europe/Paris');
				await guest.getByRole('button', { name: 'Create account' }).click();
			};
			await create(inviter.toUpperCase());
			await expect(guest.getByRole('alert')).toHaveText('Someone has that username already.');
			await expect(guest.getByLabel('Time zone')).toHaveValue('Europe/Paris');
			const { scrollWidth, clientWidth } = await guest.evaluate(() => document.documentElement);
			expect(scrollWidth).toBe(clientWidth);
			await create(username);
			await expect(guest).toHaveURL('/');
			await guest.goto('/settings');
			await expect(guest.getByText(`Signed in as ${username}`)).toBeVisible();
			await expect(guest.getByLabel('Time zone')).toHaveValue('Europe/Paris');

			// It's used up, for the inviter and for the next visitor.
			await page.goto('/settings/invitations');
			await expect(page.getByText('Works until')).toHaveCount(0);
			await context.clearCookies();
			await guest.goto(link);
			await expect(guest.getByRole('heading', { level: 2 })).toHaveText(
				'This invitation doesn’t work'
			);
			await expect(guest.getByLabel('Username')).toHaveCount(0);
			await context.close();
		});
	});
}

test('one’s own link does nothing, and a cancelled one stops working', async ({
	page,
	browser,
	baseURL
}) => {
	const username = addPerson();
	await logIn(page, username);
	await page.goto('/settings/invitations');
	await page.getByRole('button', { name: 'Create an invitation' }).click();
	const link = await page.getByRole('main').locator('code').innerText();

	const form = { username: 'nobody-new', password, again: password, timeZone: 'UTC' };
	const headers = { origin: baseURL!, accept: 'text/html' };
	await page.request.post(link, { form, headers });
	await page.goto(link);
	await expect(page.getByRole('main')).toContainText(`You’re logged in as ${username}`);

	const stranger = await browser.newContext({ baseURL });
	expect(await (await stranger.request.get(link)).text()).toContain('Create your account');
	await page.goto('/settings/invitations');
	await page.getByRole('button', { name: /^Cancel the one/ }).click();
	await expect(page.getByRole('status')).toHaveText('Cancelled. The link no longer works.');
	await expect(page.getByText('Works until')).toHaveCount(0);
	for (const answer of [
		await stranger.request.get(link),
		await stranger.request.post(link, { form, headers })
	]) {
		expect(await answer.text()).toContain('This invitation doesn’t work');
	}
	await stranger.close();
});
