import { expect, test } from '@playwright/test';
import { addDays, periodAround } from '#lib/day.ts';
import { formatWeekday } from '#lib/format.ts';
import { addMoods, addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const common = { unit: '', dueDay: null, missingIsZero: false };
const habit = { ...common, rule: 'at_least', period: 'day', amount: 1 } as const;
const eatingOut = {
	...common,
	name: 'Eating out',
	unit: '$',
	rule: 'under',
	period: 'week',
	amount: 60
} as const;

test('an entry for last Tuesday changes that week’s total', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [eatingOut]);
	await logIn(page, username);
	const lastMonday = addDays(periodAround(today, 'week')[0], -7);
	const tuesday = addDays(lastMonday, 1);

	await page.getByRole('link', { name: 'Progress' }).click();
	if (tuesday.slice(0, 7) !== today.slice(0, 7)) {
		await page.getByRole('link', { name: 'Previous month' }).click();
	}
	await page.getByRole('link', { name: formatWeekday(tuesday) }).click();
	await expect(page.getByRole('heading', { name: formatWeekday(tuesday) })).toBeVisible();
	await page.getByRole('link', { name: 'Change what’s logged' }).click();
	await page.getByLabel('Total for Eating out', { exact: true }).fill('25');
	await page.getByLabel('Total for Eating out', { exact: true }).press('Enter');
	await expect(page.getByText('$25 of $60 that week')).toBeVisible();

	await page.getByRole('link', { name: 'Pick a day' }).click();
	await expect(page.getByText('$25 Eating out')).toBeVisible();
	await page.goto(`/?day=${addDays(lastMonday, 6)}`);
	await expect(page.getByText('$25 of $60 that week')).toBeVisible();
	await page.goto('/');
	await expect(page.getByText('$0 of $60 this week')).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a day shows its mood and habits', async ({ page }) => {
		const username = addPerson();
		addTrackers(username, [
			{ ...habit, name: 'Stretch' },
			{ ...habit, name: 'Read' }
		]);
		addMoods(username, [[today, 8, 'Work']]);
		await logIn(page, username);
		await page.getByRole('button', { name: 'Mark done: Stretch' }).click();
		await page.getByRole('link', { name: 'Progress' }).click();
		const day = page.getByRole('link', {
			name: `${formatWeekday(today)}, Mood 8 of 10, 1 of 2 habits done`
		});
		await expect(day).toHaveAttribute('aria-current', 'date');
		await day.focus();
		await page.keyboard.press('Enter');
		await expect(page.getByText('Mood 8 of 10, Work')).toBeInViewport();
		await expect(page.getByText('Stretch, done')).toBeVisible();
		await expect(page.getByText('Read, not done')).toBeVisible();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBe(0);
	});
});
