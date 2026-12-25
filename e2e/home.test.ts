import { expect, test } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

test('the page loads without outside requests or sideways scrolling', async ({ page, baseURL }) => {
	const outside: string[] = [];
	page.on('request', (request) => {
		const url = request.url();
		if (!url.startsWith('data:') && new URL(url).origin !== baseURL) outside.push(url);
	});

	await logIn(page, addPerson());
	await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
	await page.evaluate(() => document.fonts.ready);

	expect(outside).toEqual([]);
	expect(await page.evaluate(() => document.fonts.check('16px Caprasimo'))).toBe(true);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});
