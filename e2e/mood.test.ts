import { expect, test } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

test('a mood can be saved, changed and removed', async ({ page }) => {
	await logIn(page, addPerson());
	await expect(page.getByText('0 of')).toContainText('this month have a mood');
	await expect(page.getByRole('button', { name: 'Remove mood' })).toBeHidden();

	await page.getByText('Low', { exact: true }).click();
	await page.getByText('Tired', { exact: true }).click();
	await page.getByLabel('One line about today').fill('An invented line');
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await expect(page.getByText('1 of')).toContainText('this month have a mood');

	await page.reload();
	await expect(page.getByRole('radio', { name: 'Low' })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: 'Tired' })).toBeChecked();
	await expect(page.getByLabel('One line about today')).toHaveValue('An invented line');

	await page.getByText('Good', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await page.reload();
	await expect(page.getByRole('radio', { name: 'Good' })).toBeChecked();
	await expect(page.getByText('1 of')).toBeVisible();

	await page.getByRole('button', { name: 'Remove mood' }).click();
	await expect(page.getByText('0 of')).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
	await expect(page.getByLabel('One line about today')).toHaveValue('');
});

test('yesterday has its own mood', async ({ page }) => {
	await logIn(page, addPerson());
	await page.getByText('Great', { exact: true }).click();
	await page.getByRole('link', { name: 'Open yesterday' }).click();
	await expect(page.getByRole('heading', { name: 'How was this day?' })).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
	await page.getByText('Rough', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await page.getByRole('link', { name: 'Back to today' }).click();
	await expect(page.getByRole('heading', { name: 'How was today?' })).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
});

test('a bad mood, a day to come and too long tags are refused', async ({ page, baseURL }) => {
	await logIn(page, addPerson());
	const send = async (path: string, form: Record<string, string>) =>
		(await page.request.post(path, { form, headers: { origin: baseURL! } })).status();
	expect(await send('/?/setMood', { mood: '6' })).toBe(400);
	expect(await send('/?/setMood&day=2999-01-01', { mood: '3' })).toBe(404);
	expect(await send('/?/removeMood&day=2999-01-01', {})).toBe(404);
	expect(await send('/?/setTags', { tags: 'x'.repeat(31) })).toBe(400);
	await page.reload();
	await expect(page.getByText('0 of')).toBeVisible();
	await expect(page.getByRole('checkbox')).toHaveCount(6);
});

test('tags can be edited, and a day keeps the ones it has', async ({ page }) => {
	await logIn(page, addPerson());
	await page.getByText('Okay', { exact: true }).click();
	await page.getByText('Work', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');

	const editTags = page.getByText('Edit tags');
	expect((await editTags.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await editTags.click();
	await page.getByLabel('One tag per line').fill('Garden\nFamily');
	await page.getByRole('button', { name: 'Save tags' }).click();
	await expect(page.getByRole('checkbox')).toHaveCount(3);
	await expect(page.getByRole('checkbox', { name: 'Garden' })).not.toBeChecked();
	await expect(page.getByRole('checkbox', { name: 'Work' })).toBeChecked();
	await expect(page.getByLabel('One tag per line')).toHaveValue('Garden\nFamily');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a mood can be saved with the keyboard and removed', async ({ page }) => {
		await logIn(page, addPerson());
		await page.getByRole('radio', { name: 'Okay' }).focus();
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Enter');
		await expect(page.getByRole('radio', { name: 'Good' })).toBeChecked();
		await expect(page.getByText('1 of')).toBeVisible();
		await page.getByRole('button', { name: 'Remove mood' }).click();
		await expect(page.getByText('0 of')).toBeVisible();
	});

	test('saving tags stays on the same day', async ({ page }) => {
		await logIn(page, addPerson());
		await page.getByRole('link', { name: 'Open yesterday' }).click();
		await page.getByText('Edit tags').click();
		await page.getByRole('button', { name: 'Save tags' }).click();
		await expect(page.getByRole('status')).toContainText('Tags saved.');
		await expect(page.getByRole('heading', { name: 'How was this day?' })).toBeVisible();
	});
});
