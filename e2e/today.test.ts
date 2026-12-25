import { expect, test } from '@playwright/test';
import { addPerson, logIn } from './person.ts';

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
