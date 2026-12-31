import { expect, test, type Page } from '@playwright/test';
import { addDays } from '../src/lib/day.ts';
import { formatWeekday } from '../src/lib/format.ts';
import { addLogEntry } from '../src/lib/server/db/log.ts';
import { setMood } from '../src/lib/server/db/mood.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, databasePath, hasStarted, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const ago = (days: number) => addDays(today, -days);
/** With the year if it's another one. */
const titleOf = (day: string) =>
	formatWeekday(day) + (day.slice(0, 4) === today.slice(0, 4) ? '' : ` ${day.slice(0, 4)}`);
const on = (page: Page, day: string) =>
	page.getByRole('region', { name: titleOf(day), exact: true });
const write = async (page: Page, kind: string, text: string) => {
	await page.locator('label', { hasText: kind }).click();
	await page.getByRole('textbox', { name: 'New entry' }).fill(text);
	await page.getByRole('button', { name: 'Add', exact: true }).click();
};

for (const javaScriptEnabled of [true, false]) {
	test.describe(`log with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('entries are added, changed and deleted, also on a past day', async ({ page }) => {
			await logIn(page, addPerson());
			await page.getByRole('link', { name: 'Log', exact: true }).click();
			await expect(on(page, today)).toContainText('Nothing written.');
			await write(page, 'Note', 'A better <b>desk</b>');
			await write(page, 'Event', 'Coffee');
			const entries = on(page, today).getByRole('listitem');
			// What a screen reader says has the kind in it.
			await expect(entries).toHaveText([/Note: A better <b>desk<\/b> \d+:\d\d/, /Event: Coffee/]);

			await page.getByRole('link', { name: 'Coffee' }).click();
			await page.getByLabel('Text').fill('Tea');
			await page.getByRole('radio', { name: 'Note' }).check();
			await page.getByRole('button', { name: 'Save' }).click();
			await expect(page).toHaveURL('/log');
			await expect(entries.nth(1)).toHaveText(/Note: Tea/);

			await page.getByLabel('Pick a day').fill(ago(3));
			await page.getByRole('button', { name: 'Open' }).click();
			await expect(page.getByRole('heading', { level: 1 })).toHaveText(titleOf(ago(3)));
			await write(page, 'Note', 'Written later');
			await expect(on(page, ago(3)).getByRole('listitem')).toHaveText(['Note: Written later']);
			await page.getByRole('link', { name: 'Today', exact: true }).last().click();
			await expect(on(page, ago(3))).toContainText('Written later');

			await page.getByRole('link', { name: 'Written later' }).click();
			await page.getByRole('button', { name: 'Delete this entry' }).click();
			await expect(page).toHaveURL(`/log?day=${ago(3)}`);
			await expect(on(page, ago(3))).toContainText('Nothing written.');
		});

		test('a to-do is the same one as on Today', async ({ page }) => {
			await logIn(page, addPerson());
			await page.goto('/log');
			await write(page, 'To-do', 'Compare phone plans');
			const entry = on(page, today).getByRole('listitem');
			await expect(entry).toHaveText('To-do: Compare phone plans On your list');
			await page.goto('/');
			await page.getByRole('button', { name: 'Move Compare phone plans to the backlog' }).click();
			await expect(page.locator('summary', { hasText: 'Backlog' })).toHaveText('Backlog, 1 item');
			await page.goto('/log');
			await expect(entry).toHaveText('To-do: Compare phone plans In backlog');
			await expect(page.getByRole('link', { name: 'Compare phone plans' })).toHaveAttribute(
				'href',
				/\/todos\/\d+$/
			);
		});
	});
}

test('it works by keyboard, and the field is ready for the next one', async ({ page }) => {
	await logIn(page, addPerson());
	await page.goto('/log');
	await hasStarted(page);
	await page.getByRole('radio', { name: 'Note' }).focus();
	await page.keyboard.press('ArrowRight');
	await expect(page.getByRole('radio', { name: 'Event' })).toBeChecked();
	await page.keyboard.press('Tab');
	await page.keyboard.type('Coffee');
	await page.keyboard.press('Enter');
	await expect(on(page, today)).toContainText('Event: Coffee');
	const field = page.getByRole('textbox', { name: 'New entry' });
	await expect(field).toBeFocused();
	await expect(field).toHaveValue('');
});

test('the line from Mood is on its day, and earlier days come on request', async ({ page }) => {
	const username = addPerson();
	{
		using db = openDatabase(databasePath);
		const { id } = findLogin(db, username)!;
		setMood(db, id, ago(1), { value: 7, note: 'A quiet day', feelings: [], tags: [] });
		for (let i = 2; i < 40; i++) {
			addLogEntry(db, id, ago(i), { kind: 'note', text: `Entry ${i}.` }, new Date());
		}
	}
	await logIn(page, username);
	await page.goto('/log');
	await expect(on(page, ago(1))).toContainText('A quiet day From Mood');
	await expect(page.getByRole('region')).toHaveCount(15);
	await expect(on(page, ago(14))).toContainText('Entry 14.');
	await page.getByRole('link', { name: 'Earlier days' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(titleOf(ago(15)));
	await expect(on(page, ago(15))).toContainText('Entry 15.');
	await page.getByRole('link', { name: 'Earlier days' }).click();
	await expect(on(page, ago(39))).toContainText('Entry 39.');
	await expect(page.getByRole('link', { name: 'Earlier days' })).toHaveCount(0);

	await page.goto('/log');
	await page.getByRole('link', { name: 'A quiet day' }).click();
	await expect(page).toHaveURL(`/?day=${ago(1)}#mood`);
	await expect(page.getByLabel('How was your day?')).toHaveValue('A quiet day');
});

test('a long entry is refused, and the page fits a phone', async ({ page }) => {
	await logIn(page, addPerson());
	await page.goto('/log');
	await page.getByRole('textbox', { name: 'New entry' }).evaluate((field) => {
		field.removeAttribute('maxlength');
	});
	await write(page, 'Note', 'x'.repeat(501));
	await expect(page.getByText('An entry can have up to 500 characters.')).toBeVisible();
	await write(page, 'Note', 'x'.repeat(500));
	await expect(on(page, today).getByRole('listitem')).toHaveCount(1);
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
});
