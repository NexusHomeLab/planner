import { expect, test, type Page } from '@playwright/test';
import { addDays, periodAround } from '../src/lib/day.ts';
import { formatWeekday } from '../src/lib/format.ts';
import { addPerson, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const field = (page: Page) => page.getByLabel('By (optional)');
const calendar = (page: Page) => page.getByRole('dialog', { name: 'Calendar' });
const open = (page: Page) => page.getByRole('button', { name: 'Show the calendar' }).click();
const day = (page: Page, day: string) =>
	calendar(page).getByRole('button', { name: `${formatWeekday(day)} ${day.slice(0, 4)}` });

/** Whether the calendar is Pillar's. A phone opens its own. */
const isOurs = () => test.info().project.name === 'desktop';

async function newGoal(page: Page) {
	await logIn(page, addPerson());
	await page.goto('/trackers?kind=goal');
}

test('a phone uses its own calendar', async ({ page }) => {
	test.skip(isOurs());
	await newGoal(page);
	await expect(field(page)).toHaveAttribute('type', 'date');
	await expect(page.getByRole('button', { name: 'Show the calendar' })).toBeHidden();
});

test('a day can be chosen in the calendar, and taken away again', async ({ page }) => {
	test.skip(!isOurs());
	await newGoal(page);
	await open(page);
	await expect(day(page, today)).toBeFocused();
	await expect(calendar(page)).toBeInViewport({ ratio: 1 });
	const [, last] = periodAround(today, 'month');
	const next = addDays(last, 1);
	await calendar(page).getByRole('button', { name: 'Next month' }).click();
	await day(page, next).click();
	await expect(calendar(page)).toBeHidden();
	await expect(field(page)).toHaveValue(next);

	await open(page);
	await expect(day(page, next)).toHaveAttribute('aria-pressed', 'true');
	await calendar(page).getByRole('button', { name: 'No due day' }).click();
	await expect(field(page)).toHaveValue('');
});

test('the calendar works with the keyboard', async ({ page }) => {
	test.skip(!isOurs());
	await newGoal(page);
	const button = page.getByRole('button', { name: 'Show the calendar' });
	await button.press('Enter');
	await expect(day(page, today)).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(day(page, addDays(today, 7))).toBeFocused();
	await page.keyboard.press('ArrowRight');
	await page.keyboard.press('Enter');
	await expect(field(page)).toHaveValue(addDays(today, 8));
	await expect(button).toBeFocused();

	// Days before today can't be chosen here.
	await button.press('Enter');
	await expect(day(page, addDays(today, 8))).toBeFocused();
	for (let i = 0; i < 3; i++) await page.keyboard.press('PageUp');
	await expect(day(page, today)).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(calendar(page)).toBeHidden();
	await expect(button).toBeFocused();
	await expect(field(page)).toHaveValue(addDays(today, 8));
});

test('a day can be typed, and the calendar follows', async ({ page }) => {
	test.skip(!isOurs());
	await newGoal(page);
	await field(page).fill('2031-05-17');
	await open(page);
	await expect(calendar(page).getByRole('heading', { name: 'May 2031' })).toBeVisible();
	await expect(day(page, '2031-05-17')).toBeFocused();
});

test('a day that’s needed can’t be taken away, or be after today', async ({ page }) => {
	test.skip(!isOurs());
	await logIn(page, addPerson());
	await page.goto('/log');
	await open(page);
	await expect(day(page, today)).toBeFocused();
	await expect(calendar(page).getByRole('button', { name: 'No due day' })).toHaveCount(0);
	await expect(calendar(page).getByRole('button', { name: 'Next month' })).toBeDisabled();
	await page.keyboard.press('ArrowRight');
	await expect(day(page, today)).toBeFocused();
	await page.keyboard.press('ArrowLeft');
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Pick a day')).toHaveValue(addDays(today, -1));
});
