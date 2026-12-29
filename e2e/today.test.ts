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

test('a day that hasn’t come can’t be opened or changed', async ({ page, baseURL }) => {
	await logIn(page, addPerson());
	for (const day of ['2999-01-01', '2026-02-30', 'soon', '0000-01-01', '1999-12-31']) {
		expect((await page.goto(`/?day=${day}`))?.status()).toBe(404);
		expect((await page.goto(`/progress?day=${day}`))?.status()).toBe(404);
	}
	for (const action of ['add', 'set', 'setMood', 'finishStep']) {
		const response = await page.request.post(`/?/${action}&day=2999-01-01`, {
			form: { tracker: 1, amount: 1, mood: 3, step: 1 },
			headers: { origin: baseURL! }
		});
		expect(response.status()).toBe(404);
	}
});

const yesterday = addDays(new Date().toISOString().slice(0, 10), -1);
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

test('one tap logs a habit without an amount, and undo restores it exactly', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 },
		{ ...common, name: 'Swim', rule: 'at_least', period: 'week', amount: 3 }
	]);
	await logIn(page, username);
	const status = page.getByRole('status');

	await page.getByRole('button', { name: 'Stretch Not yet' }).click();
	await expect(page.getByRole('button', { name: 'Stretch Done', pressed: true })).toBeVisible();
	await expect(page.getByText('1 of 2 habits done.')).toBeVisible();
	await page.getByRole('button', { name: 'Stretch Done' }).click();
	await expect(status).toContainText('Stretch: cleared');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('button', { name: 'Stretch Done' })).toBeVisible();

	await page.getByRole('button', { name: 'Swim 0 of 3 days' }).click();
	await expect(status).toContainText('Swim: done');
	await expect(page.getByRole('button', { name: 'Swim 1 of 3 days', pressed: true })).toBeVisible();
});

test('a habit with an amount takes any total, also above its target', async ({ page }) => {
	const username = addPerson();
	const name = 'A habit with quite a long name';
	addTrackers(username, [
		{ ...water, name, amount: 8 },
		{ ...common, name: 'Walk', unit: 'steps', rule: 'at_least', period: 'day', amount: 10000 }
	]);
	await logIn(page, username);
	const total = page.getByLabel(`Total for ${name}`, { exact: true });
	const save = page.getByRole('button', { name: `Save total for ${name}` });
	const undo = page.getByRole('button', { name: 'Undo' });

	// Nothing logged isn't zero.
	await expect(page.getByText('At least 8 glasses')).toBeVisible();
	await expect(total).toHaveValue('');

	await total.fill('9.5');
	await save.click();
	await expect(page.getByText('9.5 of 8 glasses, done')).toBeVisible();
	await expect(page.getByText('1 of 2 habits done.')).toBeVisible();
	await expect(total).toHaveValue('9.5');

	// Adding past the target goes on counting instead of clearing it.
	await page.getByRole('button', { name: `Add 1 to ${name}` }).click();
	await expect(page.getByText('10.5 of 8 glasses, done')).toBeVisible();
	await expect(total).toHaveValue('10.5');
	await undo.click();
	await expect(total).toHaveValue('9.5');

	await total.fill('0');
	await total.press('Enter');
	await expect(page.getByText('0 of 8 glasses')).toBeVisible();
	await total.fill('');
	await save.click();
	await expect(page.getByText('At least 8 glasses')).toBeVisible();

	// A part of a large target can be logged too.
	await page.getByLabel('Total for Walk', { exact: true }).fill('7400');
	await page.getByLabel('Total for Walk', { exact: true }).press('Enter');
	await expect(page.getByText('7,400 of 10,000 steps')).toBeVisible();

	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
});

test('a number that isn’t saved stays off other days', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 8 }]);
	await logIn(page, username);
	await page.goto(`/?day=${yesterday}`);
	const total = page.getByLabel('Total for Drink water', { exact: true });
	await total.fill('5');
	await page.getByRole('link', { name: 'Today', exact: true }).click();
	await expect(page.getByRole('link', { name: 'Back to the month' })).toBeHidden();
	await expect(total).toHaveValue('');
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
	await expect(page.getByText('2 of 3 glasses')).toBeVisible();
});

test('logging yesterday doesn’t change today', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 1 }]);
	await logIn(page, username);
	await page.goto(`/?day=${yesterday}`);
	await page.getByRole('button', { name: 'Add 1 to Drink water' }).click();
	await expect(page.getByText('1 of 1 glasses, done')).toBeVisible();
	await page.getByRole('link', { name: 'Today', exact: true }).click();
	await expect(page.getByText('At least 1 glasses')).toBeVisible();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('a habit can be logged and undone', async ({ page }) => {
		const username = addPerson();
		addTrackers(username, [
			{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 },
			{ ...water, amount: 8 }
		]);
		await logIn(page, username);
		await page.getByRole('button', { name: 'Mark done' }).click();
		await expect(page.getByRole('button', { name: 'Stretch Done' })).toBeVisible();
		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(page.getByRole('button', { name: 'Stretch Not yet' })).toBeVisible();

		await page.getByLabel('Total for Drink water', { exact: true }).fill('9');
		await page.getByRole('button', { name: 'Save total for Drink water' }).click();
		await expect(page.getByText('9 of 8 glasses, done')).toBeVisible();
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
	await page.goto(`/?day=${yesterday}`);
	const correct = page.getByText('Correct a total');
	expect((await correct.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	await correct.click();
	await page.getByLabel('Total for the day').fill('6');
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('6 of 8 glasses')).toBeVisible();
	await page.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(page.getByText('At least 8 glasses')).toBeVisible();
	await expect(page.getByLabel('Tracker', { exact: true })).toContainText('nothing logged');
});
