import { expect, test } from '@playwright/test';
import { addDays } from '#lib/day.ts';
import { addEntries, addPerson, addTrackers, logIn } from './person.ts';

test('today is the date where the person is', async ({ page }) => {
	// These two are never on the same date.
	for (const timeZone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
		await page.context().clearCookies();
		await logIn(page, addPerson(timeZone));
		const date = new Date().toLocaleDateString('en-GB', {
			timeZone,
			day: 'numeric',
			month: 'long'
		});
		await expect(page.getByRole('heading', { level: 1 })).toContainText(date);
	}
});

test('yesterday can be opened, but not a day that hasn’t come', async ({ page }) => {
	await logIn(page, addPerson());
	const today = await page.getByRole('heading', { level: 1 }).innerText();
	await page.getByRole('link', { name: 'Open yesterday' }).click();
	await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(today);
	await page.getByRole('link', { name: 'Back to today' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(today);

	for (const day of ['2999-01-01', '2026-02-30', 'soon']) {
		expect((await page.goto(`/?day=${day}`))?.status()).toBe(404);
	}
});

const common = { unit: '', dueDay: null, missingIsZero: false };
const water = {
	...common,
	name: 'Drink water',
	unit: 'glasses',
	rule: 'at_least',
	period: 'day'
} as const;

test('the habit to start with is the one least on track for its own target', async ({ page }) => {
	const username = addPerson();
	const today = new Date().toISOString().slice(0, 10);
	const start = addDays(today, -14);
	addTrackers(
		username,
		[
			{ ...common, name: 'Swim', rule: 'at_least', period: 'week', amount: 2 },
			{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 }
		],
		start
	);
	// Swim was done on fewer days, but that's all it asks for. Stretch was done on half of its days.
	const on = (...days: number[]) => days.map((day): [string, number] => [addDays(start, day), 1]);
	addEntries(username, 'Swim', on(0, 1, 2, 3, 4));
	addEntries(username, 'Stretch', on(0, 1, 2, 3, 4, 5, 6));
	await logIn(page, username);
	await expect(page.getByRole('heading', { name: 'Start with: Stretch' })).toBeVisible();
	await expect(page.getByText('Least on track over the last 4 weeks.')).toBeVisible();
});

test('one tap logs a habit, and undo restores it exactly', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...water, amount: 3 },
		{ ...common, name: 'Move', unit: 'min', rule: 'at_least', period: 'day', amount: 30 },
		{ ...common, name: 'Swim', rule: 'at_least', period: 'week', amount: 3 }
	]);
	await logIn(page, username);
	const status = page.getByRole('status');
	const undo = page.getByRole('button', { name: 'Undo' });

	await page.getByRole('button', { name: 'Move 30 min' }).click();
	await expect(page.getByRole('button', { name: 'Move Done', pressed: true })).toBeVisible();
	await expect(status).toContainText('Move: 30 min');
	await expect(page.getByText('1 of 3 habits done.')).toBeVisible();
	await undo.click();
	await expect(page.getByRole('button', { name: 'Move 30 min', pressed: false })).toBeVisible();

	for (const count of ['1 of 3', '2 of 3']) {
		await page.getByRole('button', { name: /^Drink water/ }).click();
		await expect(page.getByRole('button', { name: `Drink water ${count}` })).toBeVisible();
	}
	await page.getByRole('button', { name: /^Drink water/ }).click();
	await page.getByRole('button', { name: 'Drink water Done' }).click();
	await expect(status).toContainText('Drink water: cleared');
	await undo.click();
	await expect(page.getByRole('button', { name: 'Drink water Done' })).toBeVisible();

	await page.getByRole('button', { name: 'Swim 0 of 3 days' }).click();
	await expect(status).toContainText('Swim: done');
	await expect(page.getByRole('button', { name: 'Swim 1 of 3 days', pressed: true })).toBeVisible();
});

test('bad input and an undo that’s too late change nothing', async ({ page, baseURL }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 3 }]);
	await logIn(page, username);
	const tracker = await page.locator('input[name=tracker]').first().inputValue();
	const send = (action: string, form: Record<string, string>) =>
		page.request.post(`/?/${action}`, { form, headers: { origin: baseURL! } });

	for (const amount of ['lots', '', '-1']) {
		expect((await send('add', { tracker, amount })).status()).toBe(400);
	}
	expect((await send('add', { tracker: 'x', amount: '1' })).status()).toBe(404);
	await send('set', { tracker, amount: '2' });
	const late = await send('undo', { tracker, before: '', after: '1' });
	expect(await late.text()).toContain('It has changed since');
	await page.reload();
	await expect(page.getByRole('button', { name: 'Drink water 2 of 3' })).toBeVisible();
});

test('logging yesterday doesn’t change today', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 1 }]);
	await logIn(page, username);
	await page.getByRole('link', { name: 'Open yesterday' }).click();
	await expect(page.getByRole('link', { name: 'Back to today' })).toBeVisible();
	await page.getByRole('button', { name: 'Drink water 0 of 1' }).click();
	await expect(page.getByRole('button', { name: 'Drink water Done' })).toBeVisible();
	await page.getByRole('link', { name: 'Back to today' }).click();
	await expect(page.getByRole('button', { name: 'Drink water 0 of 1' })).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('a habit can be logged and undone', async ({ page }) => {
		const username = addPerson();
		addTrackers(username, [{ ...water, amount: 1 }]);
		await logIn(page, username);
		await page.getByRole('button', { name: 'Mark done' }).click();
		await expect(page.getByRole('button', { name: 'Drink water Done' })).toBeVisible();
		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(page.getByRole('button', { name: 'Drink water 0 of 1' })).toBeVisible();
	});
});

test('a budget is added to with a quick amount or another one', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Eating out', unit: '$', rule: 'under', period: 'month', amount: 40 },
		{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'day', amount: 5 }
	]);
	await logIn(page, username);
	const status = page.getByRole('status');

	await expect(page.getByRole('button', { name: 'Add $1 to Snacks' })).toBeVisible();
	await page.getByRole('button', { name: 'Add $2 to Eating out' }).click();
	await expect(status).toContainText('Eating out: added $2');
	await expect(page.getByText('$38 left')).toBeVisible();
	await page.getByLabel('Other amount for Eating out').fill('40.50');
	await page.getByLabel('Other amount for Eating out').press('Enter');
	await expect(page.getByText('$2.50 over')).toBeVisible();
	await expect(page.getByLabel('Other amount for Eating out')).toHaveValue('');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByText('$2 of $40 this month')).toBeVisible();

	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('a goal goes up by amounts or by finishing steps', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Read 5 books', unit: 'books', rule: 'reach', period: null, amount: 5 },
		{ ...common, name: 'Run', rule: 'reach', period: null, steps: ['Run 2K', 'Run 4K'] }
	]);
	await logIn(page, username);
	await page.getByRole('button', { name: 'Add one to Read 5 books' }).click();
	await expect(page.getByText('1 of 5 books')).toBeVisible();
	await expect(page.getByText('20%', { exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Finish “Run 2K”' }).click();
	await expect(page.getByText('1 of 2 steps')).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByText('0 of 2 steps')).toBeVisible();
	await page.getByRole('button', { name: 'Finish “Run 2K”' }).click();
	await page.getByRole('button', { name: 'Finish “Run 4K”' }).click();
	await expect(page.getByText('2 of 2 steps')).toBeVisible();
	await page.getByRole('button', { name: 'Not finished: Run 4K' }).click();
	await expect(page.getByRole('button', { name: 'Finish “Run 4K”' })).toBeVisible();
});

test('a total from yesterday can be corrected or removed', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 8 }]);
	await logIn(page, username);
	await page.getByRole('link', { name: 'Open yesterday' }).click();
	await expect(page.getByRole('link', { name: 'Back to today' })).toBeVisible();
	const correct = page.getByText('Correct a total');
	expect((await correct.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await correct.click();
	await page.getByLabel('Total for the day').fill('6');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Drink water 6 of 8' })).toBeVisible();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Drink water 0 of 8' })).toBeVisible();
	await expect(page.getByLabel('Tracker', { exact: true })).toContainText('nothing logged');
});
