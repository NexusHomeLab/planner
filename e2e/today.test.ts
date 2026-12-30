import { expect, test } from '@playwright/test';
import { addDays } from '#lib/day.ts';
import { formatWeekday } from '#lib/format.ts';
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
	for (const action of ['set', 'setMood', 'finishStep']) {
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

	await page.getByRole('button', { name: 'Mark done: Stretch' }).click();
	await expect(
		page.getByRole('button', { name: 'Done: Stretch', exact: true, pressed: true })
	).toBeVisible();
	await expect(page.getByText('1 of 2 habits are done')).toBeVisible();
	await page.getByRole('button', { name: 'Done: Stretch', exact: true }).click();
	await expect(status).toContainText('Stretch: cleared');
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByRole('button', { name: 'Done: Stretch', exact: true })).toBeVisible();

	await page.getByRole('button', { name: 'Mark done: Swim' }).click();
	await expect(status).toContainText('Swim: done');
	await expect(page.getByRole('button', { name: 'Done: Swim', pressed: true })).toBeVisible();
	await expect(page.getByText('1 of 3 days this week')).toBeVisible();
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

	// Save stands out only while there's something to save.
	await expect(save).toHaveClass(/pill/);
	await total.fill('9.5');
	await expect(save).toHaveClass(/button/);
	await save.click();
	await expect(save).toHaveClass(/pill/);
	await expect(page.getByText('9.5 of 8 glasses, done')).toBeVisible();
	await expect(page.getByText('1 of 2 habits are done')).toBeVisible();
	await expect(total).toHaveValue('9.5');

	await total.fill('10.5');
	await total.press('Enter');
	await expect(page.getByText('10.5 of 8 glasses, done')).toBeVisible();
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

test('a field shows its unit, and says “Total” only without one', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...water, amount: 8 },
		{ ...common, name: 'Pages', rule: 'at_least', period: 'day', amount: 20 },
		{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'day', amount: 5 }
	]);
	await logIn(page, username);
	for (const [name, unit, hint] of [
		['Drink water', 'glasses', ''],
		['Pages', '', 'Total'],
		['Snacks', '$', '']
	]) {
		const field = page.getByLabel(`Total for ${name}`, { exact: true });
		await expect(field).toHaveAttribute('placeholder', hint);
		await expect(page.locator('label').filter({ has: field })).toHaveText(unit);
	}
});

test('a number that isn’t saved stays off other days', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 8 }]);
	await logIn(page, username);
	await page.goto(`/?day=${yesterday}`);
	const total = page.getByLabel('Total for Drink water', { exact: true });
	await total.fill('5');
	await page.getByRole('link', { name: 'Next day' }).click();
	await expect(page).toHaveURL('/');
	await expect(total).toHaveValue('');
});

test('bad input and an undo that’s too late change nothing', async ({ page, baseURL }) => {
	const username = addPerson();
	addTrackers(username, [{ ...water, amount: 3 }]);
	await logIn(page, username);
	const tracker = await page.locator('input[name=tracker]').first().inputValue();
	const send = (action: string, form: Record<string, string>) =>
		page.request.post(`/?/${action}`, { form, headers: { origin: baseURL! } });

	for (const amount of ['lots', '-1']) {
		expect((await send('set', { tracker, amount })).status()).toBe(400);
	}
	expect((await send('set', { tracker: 'x', amount: '1' })).status()).toBe(404);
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
	const total = page.getByLabel('Total for Drink water', { exact: true });
	await total.fill('1');
	await total.press('Enter');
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
		await page.getByRole('button', { name: 'Mark done', exact: true }).click();
		await expect(page.getByRole('button', { name: 'Done: Stretch', exact: true })).toBeVisible();
		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(page.getByRole('button', { name: 'Mark done: Stretch' })).toBeVisible();

		await page.getByLabel('Total for Drink water', { exact: true }).fill('9');
		await page.getByRole('button', { name: 'Save total for Drink water' }).click();
		await expect(page.getByText('9 of 8 glasses, done')).toBeVisible();
	});

	test('yesterday’s total for a budget can be set, cleared and undone', async ({ page }) => {
		const username = addPerson();
		addTrackers(username, [
			{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'week', amount: 20 }
		]);
		await logIn(page, username);
		await page.getByRole('link', { name: 'Previous day' }).click();
		const total = page.getByLabel('Total for Snacks', { exact: true });
		const save = page.getByRole('button', { name: 'Save total for Snacks' });
		await total.fill('6');
		await save.click();
		await expect(total).toHaveValue('6');
		await total.fill('');
		await save.click();
		await expect(total).toHaveValue('');
		await page.getByRole('button', { name: 'Undo' }).click();
		await expect(total).toHaveValue('6');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(formatWeekday(yesterday));
	});
});

test('a budget’s total for the day can be lowered, set to 0, cleared and undone', async ({
	page
}) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Eating out', unit: '$', rule: 'under', period: 'month', amount: 40 },
		{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'day', amount: 5 }
	]);
	await logIn(page, username);
	const status = page.getByRole('status');

	const total = page.getByLabel('Total for Eating out', { exact: true });
	const save = page.getByRole('button', { name: 'Save total for Eating out' });
	const undo = page.getByRole('button', { name: 'Undo' });
	await expect(total).toHaveValue('');
	await total.fill('2');
	await save.click();
	await expect(status).toContainText('Eating out: $2');
	await expect(page.getByText('$38 left')).toBeVisible();
	await total.fill('42.50');
	await total.press('Enter');
	await expect(page.getByText('$2.50 over')).toBeVisible();
	await undo.click();
	await expect(page.getByText('$2 of $40 this month')).toBeVisible();
	await expect(total).toHaveValue('2');

	await total.fill('0.50');
	await save.click();
	await expect(status).toContainText('Eating out: $0.50');
	await total.fill('0');
	await save.click();
	await expect(status).toContainText('Eating out: $0');
	await page.reload();
	await expect(total).toHaveValue('0');
	await total.fill('');
	await save.click();
	await expect(status).toContainText('Eating out: cleared');
	await expect(total).toHaveValue('');
	await undo.click();
	await expect(total).toHaveValue('0');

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
	await page.getByLabel('Total for Read 5 books', { exact: true }).fill('1');
	await page.getByRole('button', { name: 'Save total for Read 5 books' }).click();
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

test('a total for a week, a month or a goal is for the chosen day only', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...common, name: 'Eating out', unit: '$', rule: 'under', period: 'month', amount: 200 },
		{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'day', amount: 5 },
		{ ...common, name: 'Savings', unit: '$', rule: 'reach', period: null, amount: 100 }
	]);
	const [day, before] = ['2026-07-08', '2026-07-07'];
	addEntries(username, 'Eating out', [[before, 30]]);
	addEntries(username, 'Savings', [
		[before, 10],
		[day, 20]
	]);
	await logIn(page, username);
	await page.goto(`/?day=${day}`);
	const total = (name: string) => page.getByLabel(`Total for ${name}`, { exact: true });
	const forOneDay = 'For this day only';
	await expect(total('Eating out')).toHaveAccessibleDescription(forOneDay);
	await expect(total('Savings')).toHaveAccessibleDescription(forOneDay);
	await expect(total('Snacks')).toHaveAccessibleDescription('');

	await expect(total('Eating out')).toHaveValue('');
	await total('Eating out').fill('5');
	await total('Eating out').press('Enter');
	await expect(page.getByText('$35 of $200 that month')).toBeVisible();
	await expect(total('Savings')).toHaveValue('20');
	await total('Savings').fill('15');
	await total('Savings').press('Enter');
	await expect(page.getByText('$25 of $100')).toBeVisible();
	await total('Savings').fill('');
	await total('Savings').press('Enter');
	await expect(page.getByText('$10 of $100')).toBeVisible();
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByText('$25 of $100')).toBeVisible();

	await page.getByRole('link', { name: 'Previous day' }).click();
	await expect(total('Eating out')).toHaveValue('30');
	await expect(total('Savings')).toHaveValue('10');
});

test('fields and buttons line up in every row, and fill a narrow one', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...water, amount: 8 },
		{ ...common, name: 'Stretch', rule: 'at_least', period: 'day', amount: 1 },
		{
			...common,
			name: 'A budget with quite a long name',
			rule: 'under',
			period: 'week',
			amount: 9
		},
		{ ...common, name: 'Run', rule: 'reach', period: null, steps: ['A step with a long name', 'B'] }
	]);
	await logIn(page, username);
	// Only the one for to-dos: a total is saved, not added to.
	await expect(page.getByRole('button', { name: /^Add/ })).toHaveCount(1);
	const box = async (name: string) => (await page.getByRole('button', { name }).boundingBox())!;
	const field = async (name: string) => {
		const input = (await page
			.locator('.field')
			.filter({ has: page.getByLabel(`Total for ${name}`, { exact: true }) })
			.boundingBox())!;
		const save = await box(`Save total for ${name}`);
		return { x: input.x, width: save.x + save.width - input.x, height: input.height };
	};
	const drink = await field('Drink water');
	const done = await box('Mark done: Stretch');
	const budget = await field('A budget with quite a long name');
	const step = await box('Finish “A step');
	expect([done.x, done.width]).toEqual([drink.x, drink.width]);
	expect(budget.width).toBe(drink.width);
	expect(step.width).toBe(drink.width);
	for (const { height } of [drink, done, step]) expect(height).toBeGreaterThanOrEqual(44);
	if (page.viewportSize()!.width === 375) {
		// 20 px beside the page, on both sides.
		expect([drink.x, drink.width]).toEqual([20, 335]);
	}
});

test('the columns fill up separately, and the keyboard goes part by part', async ({ page }) => {
	const username = addPerson();
	const habit = { ...common, rule: 'at_least', period: 'day', amount: 1 } as const;
	addTrackers(username, [
		...Array.from({ length: 10 }, (_, i) => ({ ...habit, name: `Habit ${i}` })),
		{ ...common, name: 'Snacks', rule: 'under', period: 'day', amount: 5 },
		{ ...common, name: 'Savings', rule: 'reach', period: null, amount: 100 }
	]);
	await logIn(page, username);
	const names = ['Habits', 'Budgets', 'Goals', 'Mood'];
	const boxes = await Promise.all(
		names.map(async (name) => {
			const heading = page.getByRole('heading', { name, exact: true });
			return (await page.locator('section').filter({ has: heading }).boundingBox())!;
		})
	);
	const [habits, budgets, goals, mood] = boxes;
	const under = (lower: typeof habits, upper: typeof habits, gap = 40) =>
		expect(lower.y).toBeCloseTo(upper.y + upper.height + gap, 0);
	const phone = page.viewportSize()!.width === 375;
	under(budgets, habits);
	under(goals, budgets);
	if (phone) {
		under(mood, goals, 44);
	} else {
		expect(mood.y).toBe(habits.y);
		expect(mood.width).toBeLessThan(habits.width);
	}

	await page.getByRole('button', { name: 'Mark done: Habit 9' }).focus();
	const passed: string[] = [];
	for (let i = 0; i < 40 && passed.at(-1) !== 'Mood'; i++) {
		await page.keyboard.press('Tab');
		const card = await page.evaluate(
			() => document.activeElement?.closest('section')?.querySelector('h3')?.textContent
		);
		if (card && card !== passed.at(-1)) passed.push(card);
	}
	expect(passed).toEqual(['Budgets', 'Goals', 'Mood']);

	const columns = await page
		.locator('.scale')
		.evaluate((scale) => getComputedStyle(scale).gridTemplateColumns.split(' ').length);
	expect(columns).toBe(phone ? 5 : 10);
});

test('buttons lead to the days around it, but not to one that hasn’t come', async ({ page }) => {
	const today = addDays(yesterday, 1);
	await logIn(page, addPerson());
	const heading = page.getByRole('heading', { level: 1 });
	const previous = page.getByRole('link', { name: 'Previous day' });
	const next = page.getByRole('link', { name: 'Next day' });
	const pick = page.getByRole('link', { name: 'Pick a day' });

	await expect(heading).toHaveText(formatWeekday(today));
	await expect(next).toHaveCount(0);
	for (const link of [previous, pick]) {
		expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
	}
	await previous.press('Enter');
	await expect(heading).toHaveText(formatWeekday(yesterday));
	await previous.click();
	await expect(heading).toHaveText(formatWeekday(addDays(today, -2)));
	await next.click();
	await expect(heading).toHaveText(formatWeekday(yesterday));
	await pick.click();
	await expect(page).toHaveURL(`/progress?day=${yesterday}#month`);
	await page.getByRole('link', { name: 'Change what’s logged' }).click();
	await expect(heading).toHaveText(formatWeekday(yesterday));
	await next.click();
	await expect(page).toHaveURL('/');
	await expect(next).toHaveCount(0);

	// Days before 2000 don't exist here.
	await page.goto('/?day=2000-01-01');
	await expect(next).toBeVisible();
	await expect(previous).toHaveCount(0);
});
