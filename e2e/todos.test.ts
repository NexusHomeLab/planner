import { expect, test, type Page } from '@playwright/test';
import { addDays, localDay } from '../src/lib/day.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { listTrackers, archiveTracker } from '../src/lib/server/db/tracker.ts';
import { createTodo, listTodos } from '../src/lib/server/db/todo.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, addTrackers, databasePath, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const list = (page: Page) => page.getByRole('region', { name: 'To do' });
const backlog = (page: Page) => page.getByRole('region', { name: 'Backlog' });
const add = async (page: Page, name: string) => {
	await page.getByRole('textbox', { name: 'New to-do' }).fill(name);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
	await expect(list(page).getByRole('link', { name })).toBeVisible();
};
/** On a phone it's one line until it's opened. */
const openBacklog = async (page: Page) => {
	const line = backlog(page).locator('summary');
	if (await line.isVisible()) await line.click();
};

for (const javaScriptEnabled of [true, false]) {
	test.describe(`to-dos with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('one is added, finished, taken back, moved, changed and deleted', async ({ page }) => {
			await logIn(page, addPerson());
			await add(page, 'Call the dentist');
			const box = page.getByRole('checkbox', { name: 'Call the dentist' });
			await box.click();
			await expect(box).toBeChecked();
			await expect(page.getByRole('button', { name: /^Move/ })).toHaveCount(0);
			await box.click();
			await expect(box).not.toBeChecked();

			await page.getByRole('button', { name: 'Move Call the dentist to the backlog' }).click();
			await expect(box).toHaveCount(0);
			await openBacklog(page);
			await expect(backlog(page)).toContainText('added today');
			await page.getByRole('button', { name: 'Do Call the dentist today' }).click();
			await expect(box).toBeVisible();

			await page.getByRole('link', { name: 'Call the dentist' }).click();
			await page.getByLabel('Name', { exact: true }).fill('Call the doctor');
			await page.getByLabel('By (optional)').fill(addDays(today, -3));
			await page.getByLabel('Minutes it takes (optional)').fill('10');
			await page.getByRole('button', { name: 'Save' }).click();
			await expect(list(page)).toContainText('3 days late, 10 min');

			await page.getByRole('link', { name: 'Call the doctor' }).click();
			await page.getByRole('button', { name: 'Delete this to-do' }).click();
			await expect(page).toHaveURL('/');
			await expect(page.getByRole('link', { name: 'Call the doctor' })).toHaveCount(0);
		});
	});
}

test('it all works by keyboard, and the field is ready for the next one', async ({ page }) => {
	await logIn(page, addPerson());
	// SvelteKit adds this element once the page has started. Before that, Enter loads the page again.
	await expect(page.locator('#svelte-announcer')).toHaveCount(1);
	const field = page.getByRole('textbox', { name: 'New to-do' });
	for (const name of ['Water the plants', 'Buy a card']) {
		await field.focus();
		await page.keyboard.type(name);
		await page.keyboard.press('Enter');
		await expect(page.getByRole('checkbox', { name })).toBeVisible();
		await expect(field).toHaveValue('');
		await expect(field).toBeFocused();
	}
	const box = page.getByRole('checkbox', { name: 'Buy a card' });
	await box.focus();
	await page.keyboard.press('Space');
	await expect(box).toBeChecked();
	await expect(box).toBeFocused();
});

test('what isn’t finished stays, and what’s finished is only on its day', async ({ page }) => {
	const username = addPerson();
	const yesterday = addDays(today, -1);
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	const fields = { dueDay: null, minutes: null };
	createTodo(db, id, { ...fields, name: 'Not finished' }, yesterday);
	createTodo(db, id, { ...fields, name: 'Finished before' }, yesterday);
	db.exec(
		`UPDATE todo SET finished_day = '${yesterday}' WHERE user_id = ${id} AND name = 'Finished before'`
	);
	await logIn(page, username);
	await expect(list(page).getByRole('checkbox')).toHaveCount(1);
	await expect(page.getByRole('checkbox', { name: 'Not finished' })).toBeVisible();

	await page.goto(`/?day=${yesterday}`);
	await expect(list(page).getByRole('checkbox')).toHaveCount(1);
	await expect(page.getByRole('checkbox', { name: 'Finished before' })).toBeChecked();
	await expect(backlog(page)).toHaveCount(0);
	await expect(page.getByRole('textbox', { name: 'New to-do' })).toHaveCount(0);

	await page.goto(`/?day=${addDays(today, -2)}`);
	await expect(list(page)).toHaveCount(0);
});

test('today is the day in the person’s own time zone', async ({ page }) => {
	// At any moment, these two are on different days.
	for (const timeZone of ['Pacific/Kiritimati', 'Pacific/Pago_Pago']) {
		await page.context().clearCookies();
		const username = addPerson(timeZone);
		await logIn(page, username);
		await add(page, 'Tidy up');
		const box = page.getByRole('checkbox', { name: 'Tidy up' });
		await box.click();
		await expect(box).toBeChecked();
		using db = openDatabase(databasePath);
		const day = localDay(new Date(), timeZone);
		const [todo] = listTodos(db, findLogin(db, username)!.id, day);
		expect(todo).toMatchObject({ addedDay: day, finishedDay: day });
	}
});

test('on a phone, the backlog is one line with its number of items', async ({ page }) => {
	const username = addPerson();
	await logIn(page, username);
	await add(page, 'Sort the photos from the summer and print the ones for the living room');
	await page.getByRole('button', { name: /^Move Sort/ }).click();
	const moved = backlog(page).getByRole('link', { name: /^Sort/ });
	if (page.viewportSize()!.width === 375) {
		await expect(moved).toBeHidden();
		await backlog(page).getByText('Backlog, 1 item').click();
	} else {
		await expect(backlog(page).getByText('Backlog, 1 item')).toBeHidden();
	}
	await expect(moved).toBeVisible();
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
});

const goal = { rule: 'reach', period: null, unit: '', dueDay: null, missingIsZero: false } as const;

test('the next step of a goal is on the list, and finishing it finishes it everywhere', async ({
	page
}) => {
	const username = addPerson();
	const steps = ['Choose the dates', 'Book the train'];
	addTrackers(
		username,
		[
			{ ...goal, name: 'Trip', dueDay: addDays(today, 60), steps },
			{ ...goal, name: 'Savings', unit: '$', amount: 900 }
		],
		today
	);
	await logIn(page, username);
	await expect(page.getByRole('heading', { name: 'Goals' })).toHaveCount(0);
	await expect(list(page).getByRole('checkbox')).toHaveCount(1);
	await expect(list(page)).toContainText('Next step for Trip, 60 days left');

	const box = (name: string) => page.getByRole('checkbox', { name });
	await box('Choose the dates').click();
	await expect(box('Choose the dates')).toBeChecked();
	await expect(box('Book the train')).not.toBeChecked();
	await page.getByRole('link', { name: 'Choose the dates' }).click();
	await expect(page).toHaveURL(/\/goals#goal-/);
	await expect(box('Choose the dates')).toBeChecked();
	await expect(page.getByRole('link', { name: 'Trip 1 of 2 steps' })).toBeVisible();

	await box('Choose the dates').click();
	await expect(box('Choose the dates')).not.toBeChecked();
	await page.getByRole('link', { name: 'Habits', exact: true }).click();
	await expect(list(page).getByRole('checkbox')).toHaveCount(1);
	await expect(box('Choose the dates')).not.toBeChecked();

	// Off the list until tomorrow, and not in the backlog.
	await page.getByRole('button', { name: 'Hide Choose the dates until tomorrow' }).click();
	await expect(list(page).getByRole('checkbox')).toHaveCount(0);
	await openBacklog(page);
	await expect(backlog(page)).not.toContainText('Choose the dates');
	using db = openDatabase(databasePath);
	db.exec(`UPDATE tracker_step SET later_day = '${addDays(today, -1)}' WHERE later_day = '${today}'
		AND tracker_id IN (SELECT id FROM tracker WHERE user_id = ${findLogin(db, username)!.id})`);
	await page.reload();
	await expect(box('Choose the dates')).toBeVisible();
});

test('a goal that’s finished or archived has no step on the list', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [
		{ ...goal, name: 'One step', steps: ['Only step'] },
		{ ...goal, name: 'Archived', steps: ['Never done'] }
	]);
	{
		using db = openDatabase(databasePath);
		const { id } = findLogin(db, username)!;
		const archived = listTrackers(db, id).find(({ name }) => name === 'Archived')!;
		archiveTracker(db, id, archived.id, today);
	}
	await logIn(page, username);
	await expect(list(page).getByRole('checkbox')).toHaveCount(1);
	await page.getByRole('checkbox', { name: 'Only step' }).click();
	await expect(page.getByRole('checkbox', { name: 'Only step' })).toBeChecked();
	await expect(list(page).getByRole('checkbox')).toHaveCount(1);
	await expect(list(page)).toContainText('For One step');
});

test('a late step is at the top, and a fallen goal has none', async ({ page }) => {
	const username = addPerson();
	const steps = ['Run 4 km', 'Run 6 km'];
	addTrackers(
		username,
		[{ ...goal, name: 'Run 10 km', dueDay: addDays(today, 7), steps }],
		addDays(today, -13)
	);
	addTrackers(
		username,
		[{ ...goal, name: 'Trip', dueDay: addDays(today, -8), steps: ['Pack'] }],
		addDays(today, -20)
	);
	await logIn(page, username);
	await add(page, 'Call the dentist');
	const boxes = list(page).getByRole('checkbox');
	await expect(boxes).toHaveCount(2);
	await expect(boxes.first()).toHaveAccessibleName('Run 4 km');
	await expect(list(page)).toContainText('3 days late for Run 10 km');
	await boxes.first().click();
	await expect(list(page)).toContainText('Next step for Run 10 km, 7 days left');
	await expect(list(page)).not.toContainText('late');
});

test('what’s typed while a to-do is being saved stays', async ({ page }) => {
	await logIn(page, addPerson());
	let answer = () => {};
	const asked = new Promise<void>((resolve) => (answer = resolve));
	await page.route(/\/\?\/addTodo/, async (route) => {
		await asked;
		await route.continue();
	});
	const field = page.getByRole('textbox', { name: 'New to-do' });
	await field.fill('Call the dentist');
	await field.press('Enter');
	await field.fill('Water the plants');
	answer();
	await expect(list(page).getByRole('link', { name: 'Call the dentist' })).toBeVisible();
	await expect(field).toHaveValue('Water the plants');
	await field.press('Enter');
	await expect(list(page).getByRole('link', { name: 'Water the plants' })).toBeVisible();
	await expect(field).toHaveValue('');
});
