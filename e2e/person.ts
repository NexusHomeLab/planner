import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { changeEntry } from '../src/lib/server/db/entry.ts';
import { setMood } from '../src/lib/server/db/mood.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { createTracker, listTrackers, type NewTracker } from '../src/lib/server/db/tracker.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { setWeeklyChange } from '../src/lib/server/db/weekly-change.ts';

/** The browser tests have their own database, which is emptied before each run. */
export const databasePath = 'data/e2e.db';

export const password = 'an invented password';

/** Adds a person nobody else uses, so tests can't affect each other. Returns their username. */
export function addPerson(timeZone = 'UTC'): string {
	const username = `test-${randomUUID().slice(0, 8)}`;
	execFileSync(process.execPath, ['src/commands/user.ts', 'add', username, timeZone], {
		env: { ...process.env, DATABASE_PATH: databasePath },
		input: password
	});
	return username;
}

export async function logIn(page: Page, username: string): Promise<void> {
	await page.goto('/login');
	await page.getByLabel('Username').fill(username);
	await page.getByLabel('Password').fill(password);
	await page.getByRole('button', { name: 'Log in' }).click();
	await page.waitForURL('/');
}

/** Waits until the page's JavaScript runs. Before that, a form loads the page again, and the focus is lost. */
export const hasStarted = (page: Page) =>
	// SvelteKit adds this element then.
	expect(page.locator('#svelte-announcer')).toHaveCount(1);

/** Also more than someone can add now, as from before there was a limit. By default they started on 6 July 2026, so earlier days can be tested too. */
export function addTrackers(
	username: string,
	trackers: NewTracker[],
	startDay = '2026-07-06'
): void {
	using db = openDatabase(databasePath);
	const { id } = findLogin(db, username)!;
	for (const tracker of trackers) {
		createTracker(db, id, tracker, startDay);
		db.exec(
			`UPDATE tracker SET archived_day = '${startDay}' WHERE user_id = ${id} AND archived_day IS NULL`
		);
	}
	db.exec(`UPDATE tracker SET archived_day = NULL WHERE user_id = ${id}`);
}

/** Doesn't wait for the disk, so a year of test data doesn't keep other tests from saving. */
function openQuickly() {
	const db = openDatabase(databasePath);
	db.exec('PRAGMA synchronous = OFF');
	return db;
}

export function addEntries(username: string, name: string, days: [string, number][]): void {
	using db = openQuickly();
	const { id: userId } = findLogin(db, username)!;
	const { id } = listTrackers(db, userId).find((tracker) => tracker.name === name)!;
	for (const [day, amount] of days) changeEntry(db, userId, id, day, () => amount);
}

export function addMoods(username: string, moods: [string, number, ...string[]][]): void {
	using db = openQuickly();
	const { id } = findLogin(db, username)!;
	for (const [day, value, ...tags] of moods)
		setMood(db, id, day, { value, feelings: [], tags, note: '' });
}

export function addWeeklyChange(username: string, monday: string, text: string): void {
	using db = openDatabase(databasePath);
	setWeeklyChange(db, findLogin(db, username)!.id, monday, text);
}
