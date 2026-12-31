import { expect, test, type Page, type Locator } from '@playwright/test';
import { addPerson, addTrackers, logIn } from './person.ts';

const background = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const light = 'rgb(243, 243, 242)';
const dark = 'rgb(23, 18, 20)';

test('follows the device until someone chooses', async ({ page }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await logIn(page, addPerson());
	expect(await background(page)).toBe(dark);

	await page.goto('/settings');
	await page.getByRole('button', { name: 'Light' }).click();
	await expect(page.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
	await expect(page).toHaveURL('/settings');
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
		await page.goto('/settings');
		await page.getByRole('button', { name: 'Dark' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect(page.locator('body')).toHaveCSS('background-color', dark);
		await page.goto('/trackers');
		await expect(page.locator('body')).toHaveCSS('background-color', dark);
	});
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

test('what the mouse is on gets a gold bar, softer than the page that’s open', async ({ page }) => {
	test.skip(page.viewportSize()!.width === 375, 'A touch screen has no hover.');
	const username = addPerson();
	addTrackers(username, [
		{
			...{ name: 'Read', unit: 'pages', rule: 'at_least', period: 'day' },
			...{ dueDay: null, missingIsZero: false, amount: 20 }
		}
	]);
	await logIn(page, username);
	const bar = (link: Locator) =>
		link.evaluate((element) => getComputedStyle(element).borderBottomColor);
	const pages = page.getByRole('navigation', { name: 'Pages' });
	const log = pages.getByRole('link', { name: 'Log' });
	const none = await bar(log);
	await log.hover();
	await expect.poll(() => bar(log)).toMatch(/0\.6\)$/);
	expect(await bar(pages.getByRole('link', { name: 'Today' }))).toBe('rgb(216, 188, 138)');
	const habit = page.getByRole('main').getByRole('link', { name: 'Read', exact: true });
	await expect(habit).toHaveCSS('text-decoration-color', 'rgba(0, 0, 0, 0)');
	await habit.hover();
	await expect(habit).toHaveCSS('text-decoration-color', 'rgb(195, 154, 92)');
	await expect.poll(() => bar(log)).toBe(none);
});
