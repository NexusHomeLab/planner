import { expect, test } from '@playwright/test';
import { addDays } from '../src/lib/day.ts';
import { addEntries, addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const daily = { unit: '', dueDay: null, missingIsZero: false, rule: 'at_least', period: 'day' };
const habit = (name: string, amount = 1, unit = '') =>
	({ ...daily, name, amount, unit }) as Parameters<typeof addTrackers>[1][number];

for (const count of [1, 2, 3, 6, 8]) {
	test(`${count} habits have up to 6 pillars in one row`, async ({ page }) => {
		const username = addPerson();
		const names = Array.from({ length: count }, (_, i) => `Practise the guitar ${i + 1}`);
		addTrackers(
			username,
			names.map((name) => habit(name, 10, 'minutes'))
		);
		await logIn(page, username);
		const links = page.locator('.temple a');
		await expect(links).toHaveCount(Math.min(count, 6));
		const tops = await links.evaluateAll((all) => all.map((a) => a.getBoundingClientRect().top));
		expect(new Set(tops).size).toBe(1);
		const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
		expect(scrollWidth).toBe(clientWidth);
		// All of them are in the numbers of the day.
		await expect(page.getByRole('spinbutton', { name: /^Total for Practise/ })).toHaveCount(count);
	});
}

test('the roof waits for every habit, also the ones without a pillar', async ({ page }) => {
	const username = addPerson();
	const names = Array.from({ length: 8 }, (_, i) => `Practice ${i + 1}`);
	addTrackers(
		username,
		names.map((name) => habit(name))
	);
	const missing = page.locator('.temple svg').filter({ visible: true }).locator('.stone.off');
	for (const name of names.slice(0, 6)) addEntries(username, name, [[today, 1]]);
	await logIn(page, username);
	await expect(page.getByText('6 of 8 habits are done')).toBeVisible();
	// Only the roof is missing.
	await expect(missing).toHaveCount(1);
	for (const name of names.slice(6)) addEntries(username, name, [[today, 1]]);
	await page.reload();
	await expect(page.getByText('8 of 8 habits are done')).toBeVisible();
	await expect(missing).toHaveCount(0);
});

test('without habits, the temple offers to add the first one', async ({ page }) => {
	await logIn(page, addPerson());
	await page.getByRole('link', { name: 'Add your first habit' }).click();
	await expect(page).toHaveURL('/trackers?kind=habit');
});

test('the words below the pillars say how the day stands', async ({ page }) => {
	const username = addPerson();
	const yesterday = addDays(today, -1);
	addTrackers(username, [
		habit('Water', 8, 'glasses'),
		habit('Read', 10, 'pages'),
		habit('Stretch'),
		{ ...habit('Swim', 2), period: 'week' }
	]);
	addEntries(username, 'Water', [
		[yesterday, 8],
		[today, 3]
	]);
	addEntries(username, 'Stretch', [[today, 1]]);
	await logIn(page, username);
	const pillar = (name: string) => page.locator('.temple').getByRole('link', { name });
	await expect(page.locator('.temple svg').first()).toHaveAttribute('aria-hidden', 'true');
	// Today isn't over, so yesterday's streak goes on.
	await expect(pillar('Water')).toHaveAccessibleName('Water 3 of 8 1-day streak');
	await expect(pillar('Read')).toHaveAccessibleName('Read Not logged');
	await expect(pillar('Stretch')).toHaveAccessibleName('Stretch Done 1-day streak');
	await expect(pillar('Swim')).toHaveAccessibleName('Swim 0 of 2 this week');
	await expect(page.getByText('1 of 4 habits are done')).toBeVisible();

	await pillar('Read').press('Enter');
	const panel = page.getByRole('dialog');
	await expect(panel.getByLabel('Total for Read', { exact: true })).toBeInViewport();
	await panel.getByRole('link', { name: 'Close' }).click();
	await expect(panel).toHaveCount(0);

	await page.getByRole('link', { name: 'Previous day' }).click();
	await expect(pillar('Water')).toHaveAccessibleName('Water 8 of 8 1-day streak');
	await expect(pillar('Stretch')).toHaveAccessibleName('Stretch Not logged');
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
	test(`saving moves only its own pillar (motion: ${reducedMotion})`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion });
		const username = addPerson();
		addTrackers(username, [habit('Water', 8), habit('Read', 10), habit('Walk', 5)]);
		addEntries(username, 'Water', [[today, 3]]);
		await logIn(page, username);
		const drawing = page.locator('.temple svg').filter({ visible: true });
		await drawing.evaluate((svg) => {
			const pillars = [...svg.querySelectorAll(':scope > g[transform]')];
			svg.addEventListener('transitionrun', ({ target }) => {
				const moved = pillars.findIndex((pillar) => pillar.contains(target as Element));
				svg.setAttribute('data-moved', `${svg.getAttribute('data-moved') ?? ''}${moved}`);
			});
		});
		await page.getByLabel('Total for Read', { exact: true }).fill('4');
		await page.getByRole('button', { name: 'Save total for Read' }).click();
		await expect(page.locator('.temple').getByText('4 of 10')).toBeVisible();
		const laid = drawing.locator(':scope > g[transform]').nth(1).locator('.stone:not(.off)');
		await expect(laid).toHaveCount(4);
		await expect(laid.last()).toHaveCSS('opacity', '1');
		expect(await drawing.getAttribute('data-moved')).toBe(
			reducedMotion === 'reduce' ? null : '1111'
		);
	});
}

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('the pillars are drawn, and lead to their habits', async ({ page }) => {
		const username = addPerson();
		addTrackers(username, [habit('Water', 8)]);
		addEntries(username, 'Water', [[today, 8]]);
		await logIn(page, username);
		const drawing = page.locator('.temple svg').filter({ visible: true });
		// Ten stones, the top and the roof.
		await expect(drawing.locator('.stone:not(.off)')).toHaveCount(12);
		await page.locator('.temple').getByRole('link', { name: 'Water' }).click();
		await expect(
			page.getByRole('dialog').getByLabel('Total for Water', { exact: true })
		).toBeInViewport();
	});
});
