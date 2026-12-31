import { expect, test, type Page } from '@playwright/test';
import { addDays, daysFrom, periodAround } from '../src/lib/day.ts';
import { formatWeekday } from '../src/lib/format.ts';
import { addEntries, addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const ago = (count: number) => addDays(today, -count);
const common = { unit: '', dueDay: null, missingIsZero: false, rule: 'at_least' } as const;
const water = { ...common, name: 'Water', unit: 'glasses', period: 'day', amount: 8 } as const;
const stretch = { ...common, name: 'Stretch', period: 'day', amount: 1 } as const;
const swim = { ...common, name: 'Swim', period: 'week', amount: 1 } as const;

const pillar = (page: Page, name: string) =>
	page.locator('.temple').getByRole('link', { name: new RegExp(`^${name}`) });
const panel = (page: Page) => page.getByRole('dialog');
const field = (page: Page) => panel(page).getByLabel('Total for Water', { exact: true });
const number = (page: Page, name: string) =>
	page.locator('dl > div').filter({ has: page.getByText(name, { exact: true }) });
const square = (page: Page, day: string) =>
	page.getByRole('button', { name: `${formatWeekday(day)} ${day.slice(0, 4)}` });

/** Water on each of the last 10 days, except 4 days ago, when it was below the target. */
function addWater() {
	const username = addPerson();
	addTrackers(username, [water, stretch], ago(400));
	addEntries(
		username,
		'Water',
		daysFrom(ago(10), ago(1)).map((day) => [day, day === ago(4) ? 5 : 8])
	);
	return username;
}

test('a pillar opens its habit, with its streaks and a field for today', async ({ page }) => {
	await logIn(page, addWater());
	await pillar(page, 'Water').click();
	await expect(page).toHaveURL(/\/habits\/\d+$/);
	await expect(page).toHaveTitle('Water · Pillar');
	await expect(panel(page).getByRole('heading', { name: 'Water', exact: true })).toBeInViewport();
	await expect(number(page, 'Current streak')).toContainText('3 days');
	await expect(number(page, 'Best streak')).toContainText('6 days');
	await expect(number(page, 'Done')).toContainText('9 days');
	await expect(number(page, 'Share of days')).toContainText('2%');

	await field(page).fill('8');
	await panel(page).getByRole('button', { name: 'Save total for Water' }).click();
	await expect(number(page, 'Current streak')).toContainText('4 days');
	await expect(pillar(page, 'Water')).toHaveAccessibleName('Water 8 of 8 4-day streak');
	await expect(square(page, today)).toHaveAccessibleName(/: 8 glasses, done$/);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(number(page, 'Current streak')).toContainText('3 days');

	await panel(page).getByRole('link', { name: 'Close' }).click();
	await expect(panel(page)).toHaveCount(0);
	await expect(page).toHaveURL('/');
	await pillar(page, 'Stretch').click();
	await expect(number(page, 'Current streak')).toContainText('0 days');
	await panel(page).getByRole('button', { name: 'Mark done: Stretch' }).click();
	await expect(number(page, 'Current streak')).toContainText('1 day');
	await page.goBack();
	await expect(panel(page)).toHaveCount(0);
	await expect(page).toHaveURL('/');
	await expect(page).toHaveTitle('Today · Pillar');
	await expect(pillar(page, 'Stretch')).toHaveAccessibleName('Stretch Done 1-day streak');
	await page.goForward();
	await expect(panel(page).getByRole('heading', { name: 'Stretch', exact: true })).toBeVisible();
});

test('closing a habit leaves Today as it was', async ({ page }) => {
	await logIn(page, addWater());
	const link = page.locator('.habit').getByRole('link', { name: 'Water', exact: true });
	const typed = page.getByLabel('Total for Water', { exact: true });
	const close = panel(page).getByRole('link', { name: 'Close' });
	await typed.fill('3');
	await link.scrollIntoViewIfNeeded();
	const before = await page.evaluate(() => scrollY);
	const ways = [
		() => close.press('Enter'),
		() => page.keyboard.press('Escape'),
		// Next to the panel.
		() => page.mouse.click(5, 5)
	];
	for (const leave of ways) {
		await link.press('Enter');
		await expect(close).toBeFocused();
		await leave();
		await expect(panel(page)).toHaveCount(0);
		await expect(page).toHaveURL('/');
		await expect(link).toBeFocused();
		expect(await page.evaluate(() => scrollY)).toBe(before);
		await expect(typed).toHaveValue('3');
	}
});

test('two quick taps on the cross go back once', async ({ page }) => {
	await logIn(page, addWater());
	await page.goto('/progress');
	await page.goto('/');
	await pillar(page, 'Water').click();
	await panel(page).getByRole('link', { name: 'Close' }).dblclick();
	await expect(panel(page)).toHaveCount(0);
	await expect(page).toHaveURL('/');
});

test('the address of a habit opens it above its day', async ({ page }) => {
	await logIn(page, addWater());
	const address = (await pillar(page, 'Water').getAttribute('href'))!;
	await page.goto('/progress');
	await page.goto(`${address}?day=${ago(4)}`);
	await expect(field(page)).toHaveValue('5');
	await panel(page).getByRole('link', { name: 'Close' }).click();
	await expect(page).toHaveURL(`/?day=${ago(4)}`);
	await expect(panel(page)).toHaveCount(0);
	await expect(pillar(page, 'Water')).toHaveAccessibleName('Water 5 of 8');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('a habit can be opened, logged and closed', async ({ page }) => {
		await logIn(page, addWater());
		await pillar(page, 'Water').click();
		await field(page).fill('8');
		await panel(page).getByRole('button', { name: 'Save total for Water' }).click();
		await expect(number(page, 'Current streak')).toContainText('4 days');
		await panel(page).getByRole('link', { name: 'Close' }).click();
		await expect(panel(page)).toHaveCount(0);
		await expect(pillar(page, 'Water')).toHaveAccessibleName('Water 8 of 8 4-day streak');
	});
});

test('a tap on the drawing of a pillar opens its habit', async ({ page }) => {
	await logIn(page, addWater());
	const drawing = page.locator('.temple svg').filter({ visible: true });
	const { height } = (await drawing.boundingBox())!;
	const { x, y, width } = (await pillar(page, 'Stretch').boundingBox())!;
	await page.mouse.click(x + width / 2, y - height / 3);
	await expect(panel(page).getByRole('heading', { name: 'Stretch', exact: true })).toBeVisible();
});

test('filling in a forgotten day repairs the streak', async ({ page }) => {
	await logIn(page, addWater());
	await page.goto(`/?day=${ago(4)}`);
	await expect(pillar(page, 'Water')).toHaveAccessibleName('Water 5 of 8');
	await pillar(page, 'Water').click();
	await field(page).fill('8');
	await panel(page).getByRole('button', { name: 'Save total for Water' }).click();
	await expect(pillar(page, 'Water')).toHaveAccessibleName('Water 8 of 8 7-day streak');
	await panel(page).getByRole('link', { name: 'Close' }).click();
	await expect(page).toHaveURL(`/?day=${ago(4)}`);
	await page.goto('/');
	await expect(pillar(page, 'Water')).toHaveAccessibleName('Water Not logged 10-day streak');
});

test('each square of the grid can be read with the keyboard', async ({ page }) => {
	await logIn(page, addWater());
	await pillar(page, 'Water').click();
	await expect(page).toHaveURL(/habits/);
	// So that the mouse isn't on a square.
	await page.reload();
	const read = (text: string) => expect(page.locator('.under p')).toContainText(text);
	await expect(square(page, today)).toHaveAttribute('tabindex', '0');
	await expect(page.locator('.weeks button[tabindex="0"]')).toHaveCount(1);
	await square(page, today).focus();
	await read('nothing logged');
	await page.keyboard.press('ArrowLeft');
	await expect(square(page, ago(7))).toBeFocused();
	await read('8 glasses, done');
	for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
	await expect(square(page, ago(4))).toBeFocused();
	await read('5 glasses, not done');
	// There's nothing after today.
	await square(page, today).focus();
	await page.keyboard.press('ArrowDown');
	await expect(square(page, today)).toBeFocused();
	await expect(square(page, addDays(today, 1))).toHaveCount(0);
});

test('the grid goes back to when the habit started', async ({ page, viewport }) => {
	await logIn(page, addWater());
	await pillar(page, 'Water').click();
	const isPhone = viewport!.width < 760;
	const weeks = page.locator('.week').filter({ visible: true });
	await expect(weeks).toHaveCount(isPhone ? 22 : 53);
	const later = page.getByRole('link', { name: 'Later' });
	await expect(later).toHaveCount(0);
	const earlier = page.getByRole('link', { name: 'Earlier' });
	const [monday] = periodAround(today, 'week');
	await earlier.click();
	await expect(square(page, addDays(monday, isPhone ? -22 * 7 : -53 * 7))).toBeVisible();
	await later.click();
	await expect(page).toHaveURL(/\/habits\/\d+$/);
	while (await earlier.count()) {
		const address = page.url();
		await earlier.click();
		await expect(page).not.toHaveURL(address);
	}
	await expect(square(page, ago(400))).toBeVisible();
	await expect(square(page, ago(401))).toHaveCount(0);
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
});

test('a weekly habit counts its weeks', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [swim], ago(28));
	addEntries(username, 'Swim', [
		[ago(14), 1],
		[ago(7), 1]
	]);
	await logIn(page, username);
	await expect(pillar(page, 'Swim')).toHaveAccessibleName('Swim 0 of 1 this week 2-week streak');
	await pillar(page, 'Swim').click();
	await expect(number(page, 'Current streak')).toContainText('2 weeks');
	await expect(number(page, 'Weeks met')).toContainText('2 of 4');
	await expect(page.getByText('The week met its target.')).toHaveCount(2);
});

test('there’s no page for a budget, or for a day before the habit started', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [stretch], ago(5));
	addTrackers(username, [{ ...common, name: 'Snacks', rule: 'under', period: 'day', amount: 3 }]);
	await logIn(page, username);
	const address = new URL((await pillar(page, 'Stretch').getAttribute('href'))!, page.url());
	const budget = await page.getByRole('link', { name: 'Edit Snacks' }).getAttribute('href');
	expect((await page.goto(`${address.pathname}?day=${ago(6)}`))!.status()).toBe(404);
	expect((await page.goto(`${address.pathname}?to=2999-01-01`))!.status()).toBe(404);
	expect((await page.goto(budget!.replace('trackers', 'habits')))!.status()).toBe(404);
});
