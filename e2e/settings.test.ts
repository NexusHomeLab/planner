import { expect, test } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

test('the icons have a name, a tooltip and enough room', async ({ page }) => {
	const username = addPerson();
	await logIn(page, username);
	const header = page.getByRole('banner');
	const icons = [
		header.getByRole('link', { name: 'Settings', exact: true }),
		header.getByRole('button', { name: `Log out ${username}`, exact: true })
	];
	await expect(header.getByRole('button')).toHaveCount(1);
	for (const icon of icons) {
		const { width, height } = (await icon.boundingBox())!;
		expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
		const tooltip = icon.locator('span');
		await expect(tooltip).toHaveCSS('opacity', '0');
		await page.keyboard.press('Tab');
		await icon.focus();
		await expect(tooltip).toHaveCSS('opacity', '1');
		const box = (await tooltip.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
		await icon.blur();
	}
	await icons[0].press('Enter');
	await expect(page).toHaveURL('/settings');
	await expect(icons[0]).toHaveAttribute('aria-current', 'page');
	await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('old addresses of access keys lead to the new ones', async ({ page }) => {
		await logIn(page, addPerson());
		for (const rest of ['/keys', '/keys/activity', '/keys/activity?show=all']) {
			expect((await page.goto(rest))?.status()).toBe(200);
			await expect(page).toHaveURL(`/settings${rest}`);
		}
		await page.getByRole('link', { name: 'Settings', exact: true }).click();
		await page.getByRole('link', { name: 'What your keys did' }).click();
		await expect(page.getByRole('heading', { name: 'What your keys did' })).toBeVisible();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBe(0);
	});
});
