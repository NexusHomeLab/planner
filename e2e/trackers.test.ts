import { expect, test, type Page } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

async function add(page: Page, kind: string, fields: Record<string, string>, period?: string) {
	await page.goto('/trackers');
	await page.getByRole('link', { name: kind }).click();
	await page.waitForURL(`/trackers?kind=${kind.toLowerCase()}`);
	await expect(page.getByRole('link', { name: kind })).toHaveAttribute('aria-current', 'true');
	for (const [label, value] of Object.entries(fields)) {
		await page.getByLabel(label, { exact: true }).fill(value);
	}
	if (period) await page.getByLabel('Every').selectOption(period);
	await page.getByRole('button', { name: 'Start' }).click();
	await expect(page.getByRole('listitem').filter({ hasText: fields.Name })).toBeVisible();
}

test('the mockup’s examples can be created', async ({ page }) => {
	await logIn(page, addPerson());
	await add(page, 'Habit', { Name: 'Drink water', Amount: '8', Unit: 'glasses' });
	await add(page, 'Habit', { Name: 'Asleep by 11', Amount: '1' });
	await add(page, 'Habit', { Name: 'Swim', Amount: '3' }, 'week');
	await add(page, 'Budget', { Name: 'Eating out', 'Stay under': '240', Unit: '$' }, 'month');
	await add(page, 'Budget', { Name: 'Screen time', 'Stay under': '420', Unit: 'min' }, 'week');
	await add(page, 'Budget', { Name: 'Calories', 'Stay under': '2100', Unit: 'cal' });
	await add(page, 'Goal', {
		Name: 'Run a 10K',
		'By (optional)': '2099-03-28',
		'Or named steps, one per line': 'Run 2K\nRun 4K'
	});
	await add(page, 'Goal', { Name: 'Emergency fund', Amount: '2000', Unit: '$' });

	const described = await page.locator('li small').allTextContents();
	expect(described).toEqual([
		'At least 8 glasses a day',
		'Every day',
		'3 days a week',
		'Under $240 a month',
		'Under 7 h a week',
		'Under 2,100 cal a day',
		'Reach 2 steps by 28 March 2099',
		'Reach $2,000'
	]);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		)
	).toBe(0);
});

test('a mistake is explained and nothing is created', async ({ page }) => {
	await logIn(page, addPerson());
	await page.goto('/trackers?kind=goal');
	await page.getByLabel('Name', { exact: true }).fill('Practise guitar');
	await page.getByRole('button', { name: 'Start' }).click();
	await expect(page.getByRole('alert')).toHaveText('Enter an amount as a number.');
	await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Practise guitar');
	await expect(page.getByRole('listitem')).toHaveCount(0);
});
