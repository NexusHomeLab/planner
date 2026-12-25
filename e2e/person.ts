import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';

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
