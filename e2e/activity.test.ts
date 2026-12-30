import { expect, test } from '@playwright/test';
import { addActivity } from '../src/lib/server/db/activity.ts';
import { createKey } from '../src/lib/server/db/api-key.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { listTrackers } from '../src/lib/server/db/tracker.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import { addPerson, addTrackers, databasePath, logIn } from './person.ts';

const access = { habits: 'log', budgets: 'none', mood: 'log', notes: 'log' } as const;

test('the page shows what a key changed, what was refused and what it read', async ({
	page,
	request
}) => {
	const username = addPerson();
	const water = { name: 'Water', unit: 'glasses', rule: 'at_least', period: 'day' } as const;
	addTrackers(username, [{ ...water, amount: 8, dueDay: null, missingIsZero: false }]);
	using db = openDatabase(databasePath);
	const { id: userId } = findLogin(db, username)!;
	const headers = { authorization: `Bearer ${createKey(db, userId, 'Assistant', access)}` };
	const [{ id }] = listTrackers(db, userId);
	const day = '2026-07-08';
	const log = (what: string, data: object) => request.post(`/api/log/${what}`, { headers, data });
	await log('amount', { tracker: id, day, set: 8 });
	await log('amount', { tracker: id, day, set: 6 });
	await log('amount', { tracker: id, day, set: 6 });
	await log('mood', { day, value: 7, feelings: ['Calm'], note: 'Private' });
	await log('mood', { day, value: 11, tags: ['x'.repeat(2000)] });
	await request.get(`/api/day?day=${day}`, { headers });

	await logIn(page, username);
	await page.goto('/settings/keys');
	await page.getByRole('link', { name: 'What your keys did' }).click();
	const entries = page.getByRole('listitem');
	await expect(entries).toHaveCount(5);
	await expect(entries.nth(0)).toContainText('Refused');
	await expect(entries.nth(0)).toContainText('Reason: There is no tag');
	await expect(entries.nth(0)).toContainText('Sent: day: "2026-07-08", value: 11');
	await expect(entries.nth(1)).toContainText('Mood: none → 7');
	await expect(entries.nth(1)).toContainText('Feelings: none → Calm');
	await expect(entries.nth(1)).not.toContainText('Tags');
	await expect(entries.nth(1)).toContainText('A note was sent');
	await expect(entries.nth(2)).toContainText('Amount: 6 glasses, unchanged');
	await expect(entries.nth(3)).toContainText('Log amount: Water');
	await expect(entries.nth(3)).toContainText('For 8 July 2026');
	await expect(entries.nth(3)).toContainText('Amount: 8 glasses → 6 glasses');
	await expect(entries.nth(3)).toContainText('with Assistant');
	expect(await page.content()).not.toContain('Private');
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBe(page.viewportSize()!.width);

	await page.getByRole('link', { name: 'Reading too' }).press('Enter');
	await expect(entries).toHaveCount(6);
	await expect(entries.first()).toContainText('Read day');
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('older entries can be reached, with times where the person is', async ({ page }) => {
		const username = addPerson('Pacific/Kiritimati');
		{
			using db = openDatabase(databasePath);
			const { id } = findLogin(db, username)!;
			const now = new Date('2026-07-08T11:30:00Z');
			for (let i = 1; i <= 60; i++) {
				const entry = { keyName: `Key ${i}.`, action: 'log_mood', outcome: 'change' } as const;
				addActivity(db, id, entry, now);
				addActivity(db, id, { ...entry, action: 'read_day', outcome: 'read' }, now);
			}
		}
		await logIn(page, username);
		await page.goto('/settings/keys/activity');
		const entries = page.getByRole('listitem');
		await expect(entries).toHaveCount(50);
		await expect(entries.first()).toContainText('9 July 2026 at 01:30 with Key 60.');
		await expect(page.getByRole('link', { name: 'Newest' })).toHaveCount(0);
		await page.getByRole('link', { name: 'Older' }).click();
		await expect(entries).toHaveCount(10);
		await expect(entries.first()).toContainText('with Key 10.');
		await expect(page.getByRole('link', { name: 'Older' })).toHaveCount(0);
		await page.getByRole('link', { name: 'Newest' }).click();
		await expect(entries).toHaveCount(50);

		await page.goto('/settings/keys/activity?show=all');
		await page.getByRole('link', { name: 'Older' }).click();
		await expect(entries.first()).toContainText('Read day');
		await expect(entries.first()).toContainText('with Key 35.');
	});
});
