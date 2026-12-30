import { expect, test, type Page } from '@playwright/test';
import { addDays, localDay } from '../src/lib/day.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { createTodo, listTodos } from '../src/lib/server/db/todo.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, databasePath, logIn } from './person.ts';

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
