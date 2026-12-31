import { expect, test, type Page } from '@playwright/test';
import { openDatabase } from '../src/lib/server/db/open.ts';
import {
	createSuggestion,
	listSuggestions,
	type NewSuggestion
} from '../src/lib/server/db/suggestion.ts';
import { createTodo, moveTodo } from '../src/lib/server/db/todo.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, databasePath, hasStarted, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const panel = (page: Page) => page.getByRole('region', { name: 'For your open time' });

function suggest(username: string, name: string, more: Partial<NewSuggestion> = {}) {
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	const reason = `Why ${name}`;
	createSuggestion(db, id, today, { name, reason, slot: null, todoId: null, ...more });
}

function addToBacklog(username: string, name: string): number {
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	const todo = createTodo(db, id, { name, dueDay: null, minutes: 10 }, today);
	moveTodo(db, id, todo, true);
	return todo;
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`suggestions with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('two are shown at once, and nothing joins the list until it’s added', async ({ page }) => {
			const username = addPerson();
			await logIn(page, username);
			await expect(panel(page)).toHaveCount(0);

			const todoId = addToBacklog(username, 'Call the dentist');
			suggest(username, 'Take a <b>walk</b>');
			suggest(username, 'Call the dentist', { todoId });
			suggest(username, 'Read a book');
			await page.goto('/');
			await expect(panel(page)).toContainText('Suggested by your assistant');
			const names = panel(page).getByRole('heading', { level: 4 });
			await expect(names).toHaveText(['Take a <b>walk</b>', 'Call the dentist']);
			await expect(panel(page)).toContainText('Why Take a <b>walk</b>');
			const list = page.getByRole('region', { name: 'To do' });
			await expect(list.getByRole('checkbox')).toHaveCount(0);

			await page.getByRole('button', { name: 'Not today: Take a <b>walk</b>' }).click();
			await expect(names).toHaveText(['Call the dentist', 'Read a book']);
			await page.getByRole('button', { name: 'Add to today: Call the dentist' }).click();
			await expect(names).toHaveText(['Read a book']);
			await expect(list.getByRole('checkbox', { name: 'Call the dentist' })).toBeVisible();
			await expect(page.locator('summary', { hasText: 'Backlog' })).toHaveText('Backlog, 0 items');
			await page.getByRole('button', { name: 'Add to today: Read a book' }).click();
			await expect(panel(page)).toHaveCount(0);
			await expect(list.getByRole('checkbox')).toHaveCount(2);

			using db = openDatabase(databasePath);
			const { id } = findLogin(db, username)!;
			expect(listSuggestions(db, id, today).map(({ answer }) => answer)).toEqual([
				...['declined', 'added', 'added']
			]);
		});
	});
}

test('the focus goes on to the next one, and to the list after the last', async ({ page }) => {
	const username = addPerson();
	suggest(username, 'Walk');
	suggest(username, 'Read');
	await logIn(page, username);
	await hasStarted(page);
	await page.getByRole('button', { name: 'Not today: Walk' }).press('Enter');
	await expect(page.getByRole('heading', { name: 'For your open time' })).toBeFocused();
	await page.getByRole('button', { name: 'Not today: Read' }).press('Enter');
	await expect(page.getByRole('heading', { name: 'To do' })).toBeFocused();
});

test('one is gone when its time is over, also from a page that stays open', async ({ page }) => {
	const username = addPerson();
	const now = Date.now();
	suggest(username, 'Passed', { slot: { start: now - 2000, end: now - 1000 } });
	suggest(username, 'Almost over', { slot: { start: now - 1000, end: now + 6000 } });
	await logIn(page, username);
	await expect(panel(page)).toContainText('Almost over');
	await expect(panel(page)).not.toContainText('Passed');
	await expect(panel(page)).toHaveCount(0, { timeout: 15000 });
	await page.goto('/?day=2026-07-08');
	await expect(panel(page)).toHaveCount(0);
});

test('a clock that’s ahead of the server’s doesn’t ask over and over', async ({ page }) => {
	const username = addPerson();
	const now = Date.now();
	suggest(username, 'Walk', { slot: { start: now - 1000, end: now + 60_000 } });
	await page.clock.install({ time: now + 60 * 60_000 });
	await logIn(page, username);
	let asked = 0;
	page.on('request', (request) => {
		if (request.url().includes('__data.json')) asked++;
	});
	await page.goto('/');
	await expect(panel(page)).toContainText('Walk');
	await page.waitForTimeout(1500);
	expect(asked).toBe(0);
});

test('it’s between the list and the backlog on a phone, and next to them otherwise', async ({
	page
}) => {
	const username = addPerson();
	suggest(username, 'Walk');
	await logIn(page, username);
	const box = async (name: string) =>
		(await page.getByRole('region', { name, exact: true }).boundingBox())!;
	const [list, open, backlog] = [
		await box('To do'),
		await box('For your open time'),
		await box('Backlog')
	];
	if (page.viewportSize()!.width === 375) {
		expect(open.y).toBeGreaterThanOrEqual(list.y + list.height);
		expect(backlog.y).toBeGreaterThanOrEqual(open.y + open.height);
	} else {
		expect(open.x).toBeGreaterThan(list.x + list.width);
		expect(open.y).toBe(list.y);
		expect(backlog.y - list.y - list.height).toBe(40);
	}
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
});
