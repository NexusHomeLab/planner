import { expect, test, type Page } from '@playwright/test';
import { addDays } from '#lib/day.ts';
import { formatNear } from '#lib/format.ts';
import { changeStep } from '../src/lib/server/db/entry.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { listTrackers } from '../src/lib/server/db/tracker.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addEntries, addPerson, addTrackers, databasePath, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const common = { unit: '', missingIsZero: false } as const;

async function add(page: Page, kind: string, fields: Record<string, string>, period?: string) {
	await page.goto('/trackers');
	await page.getByRole('link', { name: kind }).click();
	await page.waitForURL(`/trackers?kind=${kind.toLowerCase()}`);
	await expect(page.getByRole('link', { name: kind })).toHaveAttribute('aria-current', 'true');
	for (const [label, value] of Object.entries(fields)) {
		await page.getByLabel(label, { exact: true }).fill(value);
	}
	if (period) await page.getByRole('radio', { name: period }).check();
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
		'Steps, one per line (optional)': 'Run 2K\nRun 4K'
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

test('a tracker can be changed, archived and brought back', async ({ page }) => {
	await logIn(page, addPerson());
	await add(page, 'Habit', { Name: 'Read', Amount: '15', Unit: 'pages' });
	await page.getByRole('link', { name: 'Read', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Read' })).toBeVisible();
	await page.getByLabel('Amount', { exact: true }).fill('20');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('At least 20 pages a day')).toBeVisible();

	await page.getByRole('button', { name: 'Archive Read' }).click();
	await expect(page.getByRole('heading', { name: 'Habits' })).toBeHidden();
	await page.getByText('Archived (1)').click();
	await page.getByRole('button', { name: 'Bring back Read' }).click();
	await expect(page.getByRole('heading', { name: 'Habits' })).toBeVisible();
});

test('an amount can be corrected for earlier days', async ({ page }) => {
	const username = addPerson();
	const day = addDays(new Date().toISOString().slice(0, 10), -3);
	const walk = { name: 'Walk', unit: 'min', rule: 'at_least', period: 'day', amount: 30 } as const;
	const rest = { dueDay: null, missingIsZero: false };
	addTrackers(username, [{ ...walk, ...rest }]);
	addEntries(username, 'Walk', [[day, 20]]);
	await logIn(page, username);
	await page.goto(`/?day=${day}`);
	await expect(page.getByText('20 min of 30 min')).toBeVisible();
	const pencil = page.getByRole('link', { name: 'Edit Walk' });
	expect((await pencil.boundingBox())!.width).toBeGreaterThanOrEqual(44);
	await pencil.click();
	await page.getByLabel('Amount', { exact: true }).fill('20');
	await page.getByLabel('Use this amount for earlier days too').check();
	await page.getByRole('button', { name: 'Save' }).click();
	await page.waitForURL('/trackers');
	await page.goto(`/?day=${day}`);
	await expect(page.getByText('20 min of 20 min, done')).toBeVisible();
});

test('a goal’s name, due day and steps can be changed', async ({ page }) => {
	await logIn(page, addPerson());
	await add(page, 'Goal', { Name: 'Run', 'Steps, one per line (optional)': 'Run 2K\nRun 4K' });
	await page.getByRole('link', { name: 'Run', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Run' })).toBeVisible();
	await page.getByLabel('Name', { exact: true }).fill('Run a 10K');
	await page.getByLabel('By (optional)').fill('2030-03-28');
	await page.getByLabel('Step 1', { exact: true }).fill('Walk 2K');
	await page.getByLabel('Step 2', { exact: true }).fill('');
	await page.getByLabel('More steps, one per line').fill('Run 8K\nRun 10K');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByText('Reach 3 steps by 28 March 2030')).toBeVisible();

	await page.getByRole('link', { name: 'Run a 10K', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Run a 10K' })).toBeVisible();
	for (const [index, name] of ['Walk 2K', 'Run 8K', 'Run 10K'].entries()) {
		await expect(page.getByLabel(`Step ${index + 1}`, { exact: true })).toHaveValue(name);
		await page.getByLabel(`Step ${index + 1}`, { exact: true }).fill('');
	}
	// Nothing is saved when there's a mistake.
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('alert')).toHaveText('Keep at least one step.');
	await page.reload();
	await expect(page.getByLabel('Step 3', { exact: true })).toHaveValue('Run 10K');
});

test('the steps of a goal have dates that can be changed', async ({ page }) => {
	const username = addPerson();
	const steps = ['Choose the dates', 'Book the train', 'Pack'];
	const [soon, dueDay] = [addDays(today, 5), addDays(today, 30)];
	addTrackers(
		username,
		[{ ...common, name: 'Trip', rule: 'reach', period: null, dueDay, steps }],
		today
	);
	await logIn(page, username);
	await page.goto('/trackers');
	await page.getByRole('link', { name: 'Trip', exact: true }).click();
	const date = (step: number) => page.getByLabel(`Date of step ${step}`);
	await expect(date(1)).toHaveValue(addDays(today, 10));
	await expect(date(2)).toHaveValue(addDays(today, 20));
	await expect(date(3)).toHaveCount(0);
	await date(1).fill(soon);
	await page.getByRole('button', { name: 'Save' }).click();
	await page.waitForURL('/trackers');
	await page.getByRole('link', { name: 'Trip', exact: true }).click();
	await expect(date(1)).toHaveValue(soon);
	await expect(page.getByText(`By ${formatNear(dueDay, today)}`, { exact: true })).toBeVisible();
});

test('a budget can start counting missing days as zero', async ({ page }) => {
	await logIn(page, addPerson());
	await add(page, 'Budget', { Name: 'Coffees', 'Stay under': '2' });
	await page.getByRole('link', { name: 'Coffees', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Coffees' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Count days without' })).not.toBeChecked();
	await page.getByRole('checkbox', { name: 'Count days without' }).check();
	await page.getByRole('button', { name: 'Save' }).click();
	await page.waitForURL('/trackers');
	await page.getByRole('link', { name: 'Coffees', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Coffees' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Count days without' })).toBeChecked();
});

test('another person’s tracker looks the same as a missing one', async ({ page, browser }) => {
	await logIn(page, addPerson());
	await add(page, 'Habit', { Name: 'Private thing', Amount: '1' });
	await page.getByRole('link', { name: 'Private thing', exact: true }).click();
	await expect(page.getByRole('heading', { name: 'Private thing' })).toBeVisible();

	const other = await (await browser.newContext()).newPage();
	await logIn(other, addPerson());
	const answers = [];
	for (const address of [page.url(), '/trackers/999999999', '/trackers/nonsense']) {
		const response = await other.goto(address);
		answers.push([response?.status(), await other.locator('body').innerText()]);
	}
	expect(answers[0]).toEqual(answers[1]);
	expect(answers[2]).toEqual(answers[1]);
	expect(answers[0][0]).toBe(404);
	const id = page.url().split('/').at(-1);
	for (const missing of [id, 999999999]) {
		await other.goto(`/trackers?delete=${missing}`);
		await expect(other.getByRole('heading', { name: 'Trackers' })).toBeVisible();
		await expect(other.getByRole('button', { name: 'Delete for good' })).toHaveCount(0);
	}
});

const six = Array.from({ length: 6 }, (_, i) => ({
	...{ unit: '', dueDay: null, missingIsZero: false, amount: 1 },
	...{ name: `Practice ${i}`, rule: 'at_least', period: 'day' }
})) as Parameters<typeof addTrackers>[1];
const full = 'You can have 6 habits at a time. Archive or delete one to make room.';

for (const javaScriptEnabled of [true, false]) {
	test.describe(`with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });
		test('a sentence takes the place of the form when all habits are in use', async ({ page }) => {
			const username = addPerson();
			addTrackers(username, six);
			await logIn(page, username);
			await page.goto('/trackers');
			await expect(page.getByText('6 of 6 in use')).toBeVisible();
			await expect(page.getByText(full)).toBeVisible();
			await expect(page.getByRole('button', { name: 'Start' })).toHaveCount(0);
			await add(page, 'Budget', { Name: 'Eating out', 'Stay under': '240' });

			await page.getByRole('button', { name: 'Archive Practice 0' }).click();
			await expect(page.getByText('5 of 6 in use')).toBeVisible();
			await add(page, 'Habit', { Name: 'Read', Amount: '1' });
			await page.getByText('Archived (1)').click();
			await page.getByRole('button', { name: 'Bring back Practice 0' }).click();
			await expect(page.getByRole('alert')).toContainText(full);
		});

		test('deleting takes two choices, also for an archived one', async ({ page }) => {
			const username = addPerson();
			addTrackers(username, six.slice(0, 2));
			addEntries(username, 'Practice 0', [
				['2026-07-06', 1],
				['2026-07-08', 1]
			]);
			await logIn(page, username);
			await page.goto('/trackers');
			const ask = page.getByRole('link', { name: 'Delete Practice 0' });
			await ask.press('Enter');
			await expect(
				page.getByText('Delete Practice 0 and everything logged for it? This can’t be undone.')
			).toBeVisible();
			await expect(page.getByText('With 2 logged days.')).toBeVisible();
			await page.getByRole('link', { name: 'Keep it' }).press('Enter');
			await expect(ask).toBeVisible();

			await page.getByRole('button', { name: 'Archive Practice 0' }).click();
			await page.getByText('Archived (1)').click();
			await ask.click();
			await page.getByRole('button', { name: 'Delete for good' }).press('Enter');
			await expect(page.getByText('Archived (1)')).toHaveCount(0);
			await expect(page.getByRole('listitem')).toHaveCount(1);
			await page.getByRole('link', { name: 'Practice 1', exact: true }).click();
			await expect(page.getByRole('heading', { name: 'Practice 1' })).toBeVisible();
			await expect(page.getByRole('button', { name: 'Delete' })).toHaveCount(0);
		});
	});
}

test('deleting a goal says how many of its steps were finished', async ({ page }) => {
	const username = addPerson();
	const steps = ['Run 2K', 'Run 4K', 'Run 8K'];
	const rest = { unit: '', dueDay: null, missingIsZero: false };
	addTrackers(username, [{ ...rest, name: 'Run', rule: 'reach', period: null, steps }]);
	{
		using db = openDatabase(databasePath);
		const { id } = findLogin(db, username)!;
		const today = new Date().toISOString().slice(0, 10);
		for (const step of listTrackers(db, id)[0].steps.slice(0, 2)) {
			changeStep(db, id, step.id, null, today);
		}
	}
	await logIn(page, username);
	await page.goto('/trackers?kind=goal');
	await page.getByRole('link', { name: 'Delete Run' }).click();
	await expect(page.getByText('With 2 finished steps.')).toBeVisible();
	await page.getByRole('button', { name: 'Delete for good' }).click();
	await expect(page.getByRole('link', { name: 'Run', exact: true })).toHaveCount(0);
});

test('a tracker that isn’t one is never an error of the server', async ({ page }) => {
	await logIn(page, addPerson());
	const { origin } = new URL(page.url());
	for (const value of ['', 'abc', '1.5', '-1', '1e99']) {
		const asked = await page.goto(`/trackers?delete=${value}`);
		expect(asked!.status()).toBe(200);
		await expect(page.getByRole('button', { name: 'Delete for good' })).toHaveCount(0);
		for (const action of ['archive', 'restore', 'delete']) {
			const answer = await page.request.post(`/trackers?/${action}`, {
				form: { tracker: value },
				headers: { origin, accept: 'text/html' }
			});
			expect(answer.status()).toBe(404);
		}
	}
});

test('requests at the same time can’t take the same room', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, six.slice(1));
	await logIn(page, username);
	const { origin } = new URL(page.url());
	const answers = await Promise.all(
		['A', 'B', 'C', 'D'].map((name) =>
			page.request.post('/trackers?/create', {
				form: { kind: 'habit', name, amount: '1', period: 'day' },
				headers: { origin, accept: 'text/html' },
				maxRedirects: 0
			})
		)
	);
	// The others get the sentence, not a server error.
	expect(answers.map((answer) => answer.status()).sort()).toEqual([303, 400, 400, 400]);
	await page.goto('/trackers');
	await expect(page.getByText('6 of 6 in use')).toBeVisible();
	await expect(page.getByRole('listitem')).toHaveCount(6);
});

test('a goal can have an area, which the next one can choose', async ({ page }) => {
	await logIn(page, addPerson());
	await add(page, 'Goal', { Name: 'Swim 1 km', Amount: '1', 'Area (optional)': 'Health' });
	await page.getByRole('link', { name: 'Goal Reach an amount' }).click();
	await expect(page.locator('#areas option')).toHaveAttribute('value', 'Health');
	await page.getByRole('link', { name: 'Swim 1 km', exact: true }).click();
	const area = page.getByLabel('Area (optional)');
	await expect(area).toHaveValue('Health');
	await area.fill('Sport');
	await page.getByRole('button', { name: 'Save' }).click();
	await page.waitForURL('/trackers');
	await page.getByRole('link', { name: 'Swim 1 km', exact: true }).click();
	await expect(area).toHaveValue('Sport');
});

test('the page stays where it is when choosing another kind', async ({ page }) => {
	await logIn(page, addPerson());
	await page.goto('/trackers');
	await page.setViewportSize({ width: 375, height: 400 });
	const goal = page.getByRole('link', { name: /^Goal/ });
	await goal.evaluate((link) => link.scrollIntoView({ block: 'start' }));
	const before = await page.evaluate(() => scrollY);
	expect(before).toBeGreaterThan(0);
	await goal.click();
	await expect(page.getByLabel('By (optional)')).toBeAttached();
	expect(await page.evaluate(() => scrollY)).toBe(before);
	await expect(goal).toBeFocused();
});
