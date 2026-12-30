import { expect, test } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

test('the page loads without outside requests or sideways scrolling', async ({ page, baseURL }) => {
	const outside: string[] = [];
	page.on('request', (request) => {
		const url = request.url();
		if (!url.startsWith('data:') && new URL(url).origin !== baseURL) outside.push(url);
	});

	await logIn(page, addPerson());
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await page.evaluate(() => document.fonts.ready);

	expect(outside).toEqual([]);
	for (const font of ['Marcellus', 'Commissioner Variable']) {
		const loaded = (font: string) => document.fonts.check(`16px '${font}'`, 'a');
		expect(await page.evaluate(loaded, font), font).toBe(true);
	}
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('a phone can read the name and the icons without logging in', async ({ page }) => {
	await page.goto('/login');
	await expect(page.getByRole('heading', { name: 'Pillar' })).toBeVisible();
	const link = (rel: string) => page.locator(`link[rel="${rel}"]`).getAttribute('href');

	const answer = await page.request.get((await link('manifest'))!);
	const manifest = (await answer.json()) as { name: string; icons: { src: string }[] };
	expect(manifest.name).toBe('Pillar');
	for (const icon of [(await link('apple-touch-icon'))!, ...manifest.icons.map(({ src }) => src)]) {
		const image = await page.request.get(icon);
		expect(image.status()).toBe(200);
		expect(image.headers()['content-type']).toBe('image/png');
	}
});
