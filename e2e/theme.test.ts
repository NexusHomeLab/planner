import { expect, test, type Page } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

const background = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const light = 'rgb(253, 229, 214)';
const dark = 'rgb(36, 22, 49)';

test('follows the device until someone chooses', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await logIn(page, addPerson());
	expect(await background(page)).toBe(dark);

	await page.goto('/trackers?kind=goal');
	await page.getByRole('button', { name: 'Light' }).click();
	await expect(page.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL('/trackers?kind=goal');
	expect(await background(page)).toBe(light);

	await page.getByRole('button', { name: 'Auto' }).click();
	await expect(page.getByRole('button', { name: 'Auto' })).toHaveAttribute('aria-pressed', 'true');
	expect(await background(page)).toBe(dark);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	// If the first HTML already has the choice, there's nothing to flash.
	test('the choice is in the page from the start', async ({ page }) => {
		await page.emulateMedia({ colorScheme: 'light' });
		await logIn(page, addPerson());
		await page.getByRole('button', { name: 'Dark' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect(page.locator('body')).toHaveCSS('background-color', dark);
		await page.goto('/trackers');
		await expect(page.locator('body')).toHaveCSS('background-color', dark);
	});
});

test('choosing never leads to another site', async ({ page, baseURL }) => {
	await logIn(page, addPerson());
	for (const elsewhere of [
		'https://example.com/',
		'//example.com',
		'/\\example.com',
		'/.//example.com'
	]) {
		const response = await page.request.post('/theme', {
			form: { theme: 'dark', page: elsewhere },
			headers: { origin: baseURL! },
			maxRedirects: 0
		});
		expect(response.status()).toBe(303);
		const { location } = response.headers();
		expect(new URL(location, baseURL).origin).toBe(baseURL);
	}
});

test('nothing moves when the device asks for less motion', async ({ page }) => {
	await logIn(page, addPerson());
	const movingParts = () =>
		page.evaluate(() => {
			const bar = document.createElement('div');
			bar.style.transition = 'width 1s';
			bar.style.animation = 'spin 1s infinite';
			document.body.append(bar);
			const { transitionDuration, animationName } = getComputedStyle(bar);
			bar.remove();
			return [transitionDuration, animationName];
		});
	expect(await movingParts()).toEqual(['1s', 'spin']);
	await page.emulateMedia({ reducedMotion: 'reduce' });
	expect(await movingParts()).toEqual(['0s', 'none']);
});
