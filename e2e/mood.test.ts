import { expect, test } from '@playwright/test';
import { addDays } from '#lib/day.ts';
import { addPerson, logIn } from './person.ts';

const yesterday = addDays(new Date().toISOString().slice(0, 10), -1);

test('a mood can be saved, changed and removed', async ({ page }) => {
	await logIn(page, addPerson());
	await expect(page.getByText('0 of')).toContainText('this month have a mood');
	await expect(page.getByRole('button', { name: 'Remove mood' })).toBeHidden();

	await page.locator('.moods').getByText('3', { exact: true }).click();
	await page.getByText('Anxious', { exact: true }).click();
	await page.getByText('Lonely', { exact: true }).click();
	await page.getByText('Tired', { exact: true }).click();
	await page.getByLabel('One line about today').fill('An invented line');
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await expect(page.getByText('1 of')).toContainText('this month have a mood');

	await page.reload();
	await expect(page.getByRole('radio', { name: 'Mood 3 of 10' })).toBeChecked();
	await expect(page.locator('input[type=checkbox]:checked')).toHaveCount(3);
	await expect(page.getByRole('checkbox', { name: 'Anxious' })).toBeChecked();
	await expect(page.getByLabel('One line about today')).toHaveValue('An invented line');

	await page.locator('.moods').getByText('8', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await page.reload();
	await expect(page.getByRole('radio', { name: 'Mood 8 of 10' })).toBeChecked();
	await expect(page.getByText('1 of')).toBeVisible();

	await page.getByRole('button', { name: 'Remove mood' }).click();
	await expect(page.getByText('0 of')).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
	await expect(page.getByLabel('One line about today')).toHaveValue('');
});

test('yesterday has its own mood', async ({ page }) => {
	await logIn(page, addPerson());
	await page.locator('.moods').getByText('10', { exact: true }).click();
	await page.goto(`/?day=${yesterday}`);
	await expect(page.getByRole('heading', { name: 'How was this day?' })).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
	await page.locator('.moods').getByText('1', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await page.getByRole('link', { name: 'Today', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'How was today?' })).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
});

test('a bad mood, a day to come and too long tags are refused', async ({ page, baseURL }) => {
	await logIn(page, addPerson());
	const send = async (path: string, form: Record<string, string>) =>
		(await page.request.post(path, { form, headers: { origin: baseURL! } })).status();
	expect(await send('/?/setMood', { mood: '11' })).toBe(400);
	expect(await send('/?/setMood&day=2999-01-01', { mood: '3' })).toBe(404);
	expect(await send('/?/removeMood&day=2999-01-01', {})).toBe(404);
	expect(await send('/?/setLabels', { kind: 'tag', added: 'x'.repeat(31) })).toBe(400);
	await page.reload();
	await expect(page.getByText('0 of')).toBeVisible();
	await expect(page.getByRole('checkbox')).toHaveCount(18);
});

test('a feeling can be renamed, removed and brought back', async ({ page }) => {
	await logIn(page, addPerson());
	await page.locator('.moods').getByText('5', { exact: true }).click();
	await page.getByText('Sad', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');

	const edit = page.getByText('Edit feelings');
	expect((await edit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await edit.click();
	const form = page.locator('details[open] form');
	const save = async () => {
		await form.getByRole('button', { name: 'Save' }).click();
		await expect(form.getByLabel('Add more, one per line')).toHaveValue('');
	};
	await form.getByLabel('Name of Sad').fill('Down');
	await form.getByLabel('Name of Happy').fill('');
	await form.getByLabel('Add more, one per line').fill('Bored\nProud');
	await save();
	await expect(page.getByRole('checkbox', { name: 'Down' })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: 'Happy' })).toHaveCount(0);
	await expect(page.getByRole('checkbox', { name: 'Proud' })).not.toBeChecked();

	// Taken off the list, it's still on the day that has it.
	await form.getByLabel('Name of Down').fill('');
	await save();
	await expect(form.getByLabel('Name of Down')).toHaveCount(0);
	await expect(page.getByRole('checkbox', { name: 'Down' })).toBeChecked();
	await form.getByLabel('Name of Bored').fill('Down');
	await form.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Past days already use “Down”.')).toBeVisible();

	await page.goto('/progress');
	await expect(page.getByText('Mood 5 of 10, Down')).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a mood can be saved with the keyboard and removed', async ({ page }) => {
		await logIn(page, addPerson());
		await page.getByRole('radio', { name: 'Mood 5 of 10' }).focus();
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Enter');
		await expect(page.getByRole('radio', { name: 'Mood 6 of 10' })).toBeChecked();
		await expect(page.getByText('1 of')).toBeVisible();
		await page.getByRole('button', { name: 'Remove mood' }).click();
		await expect(page.getByText('0 of')).toBeVisible();
	});

	test('saving tags stays on the same day', async ({ page }) => {
		await logIn(page, addPerson());
		await page.goto(`/?day=${yesterday}`);
		await page.getByText('Edit tags').click();
		await page.locator('details[open]').getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toContainText('Tags saved.');
		await expect(page.getByRole('heading', { name: 'How was this day?' })).toBeVisible();
	});
});
