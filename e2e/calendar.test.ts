import { expect, test } from '@playwright/test';
import { addDays, periodAround } from '#lib/day.ts';
import { formatMonth, formatWeekday } from '#lib/format.ts';
import { addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);

test('an entry for last Tuesday changes that week’s total', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{
			name: 'Eating out',
			unit: '$',
			rule: 'under',
			period: 'week',
			dueDay: null,
			missingIsZero: false,
			amount: 60
		}
	]);
	await logIn(page, username);
	const lastMonday = addDays(periodAround(today, 'week')[0], -7);
	const tuesday = addDays(lastMonday, 1);

	await page.getByRole('link', { name: 'Calendar' }).click();
	await expect(page.getByRole('heading', { name: formatMonth(today) })).toBeVisible();
	if (tuesday.slice(0, 7) !== today.slice(0, 7)) {
		await page.getByRole('link', { name: 'Previous month' }).click();
	}
	await page.getByRole('link', { name: formatWeekday(tuesday) }).click();
	await expect(page.getByRole('heading', { name: formatWeekday(tuesday) })).toBeVisible();
	await page.getByRole('link', { name: 'Change what’s logged' }).click();
	await page.getByLabel('Other amount for Eating out').fill('25');
	await page.getByLabel('Other amount for Eating out').press('Enter');
	await expect(page.getByText('$25 of $60 that week')).toBeVisible();

	await page.goto(`/?day=${lastMonday}`);
	await expect(page.getByText('$0 of $60 that week')).toBeVisible();
	await page.goto(`/?day=${addDays(lastMonday, 6)}`);
	await expect(page.getByText('$25 of $60 that week')).toBeVisible();
	await page.goto('/');
	await expect(page.getByText('$0 of $60 this week')).toBeVisible();
	await page.goto(`/calendar?day=${tuesday}`);
	await expect(page.getByText('$25 Eating out')).toBeVisible();
});

test('a day shows its mood and habits', async ({ page }) => {
	const username = addPerson();
	const habit = {
		unit: '',
		rule: 'at_least',
		period: 'day',
		dueDay: null,
		missingIsZero: false
	} as const;
	addTrackers(username, [
		{ ...habit, name: 'Stretch', amount: 1 },
		{ ...habit, name: 'Read', amount: 1 }
	]);
	await logIn(page, username);
	await page.getByRole('button', { name: 'Stretch Not yet' }).click();
	await page.getByText('Good', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByText('Mood saved.')).toBeVisible();
	await page.getByRole('link', { name: 'Calendar' }).click();
	const name = `${formatWeekday(today)}, Good, 1 of 2 habits done`;
	await expect(page.getByRole('link', { name })).toHaveAttribute('aria-current', 'date');
	await expect(page.getByText('Stretch, done')).toBeVisible();
	await expect(page.getByText('Read, not done')).toBeVisible();
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});
