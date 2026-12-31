import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import type { Access } from '../src/lib/access.ts';
import { addDays, localDay } from '../src/lib/day.ts';
import { formatTime } from '../src/lib/format.ts';
import { createKey } from '../src/lib/server/db/api-key.ts';
import { openDatabase } from '../src/lib/server/db/open.ts';
import { findLogin } from '../src/lib/server/db/user.ts';
import {
	addEntries,
	addMoods,
	addPerson,
	addTrackers,
	databasePath,
	logIn,
	password
} from './person.ts';

/** It's always at least one date later in the first than in the second. */
const [early, late] = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'];

test('the gear has a name, a tooltip and enough room', async ({ page }) => {
	const username = addPerson();
	await logIn(page, username);
	const header = page.getByRole('banner');
	const gear = header.getByRole('link', { name: 'Settings', exact: true });
	await expect(header.getByRole('button')).toHaveCount(0);
	const { width, height } = (await gear.boundingBox())!;
	expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
	const tooltip = gear.locator('span');
	await expect(tooltip).toHaveCSS('opacity', '0');
	await page.keyboard.press('Tab');
	await gear.focus();
	await expect(tooltip).toHaveCSS('opacity', '1');
	const box = (await tooltip.boundingBox())!;
	expect(box.x).toBeGreaterThanOrEqual(0);
	expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
	await gear.press('Enter');
	await expect(page).toHaveURL('/settings');
	await expect(gear).toHaveAttribute('aria-current', 'page');
	await expect(page.getByText(`Signed in as ${username}`)).toBeVisible();
	await expect(page.getByRole('button', { name: `Log out ${username}` })).toBeVisible();
});

test('the bar at the bottom of a phone makes way while someone types', async ({ page }) => {
	test.skip(page.viewportSize()!.width !== 375, 'Wide screens have no bar.');
	await logIn(page, addPerson());
	const bar = page.getByRole('navigation', { name: 'Pages' });
	const { y, height } = (await bar.boundingBox())!;
	expect(y + height).toBe(page.viewportSize()!.height);
	const note = page.getByLabel('How was your day?');
	await note.focus();
	await expect(bar).toBeHidden();
	await note.blur();
	await expect(bar).toBeVisible();
	// The last thing on the page can be scrolled clear of it.
	await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
	const save = (await page.getByRole('button', { name: 'Save mood' }).boundingBox())!;
	expect(save.y + save.height).toBeLessThan(y);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('the time zone can be changed', async ({ page }) => {
		await logIn(page, addPerson());
		await page.goto('/settings');
		const zone = page.getByRole('combobox', { name: 'Time zone' });
		await expect(zone).toHaveValue('UTC');
		await zone.selectOption('America/New_York');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toHaveText('Saved.');
		await expect(zone).toHaveValue('America/New_York');
		await expect(page.getByText(/^It’s .* in America\/New York\.$/)).toBeVisible();
	});

	test('old addresses of access keys lead to the new ones', async ({ page }) => {
		await logIn(page, addPerson());
		for (const rest of ['/keys', '/keys/activity', '/keys/activity?show=all']) {
			expect((await page.goto(rest))?.status()).toBe(200);
			await expect(page).toHaveURL(`/settings${rest}`);
		}
		await page.getByRole('link', { name: 'Settings', exact: true }).click();
		await page.getByRole('link', { name: 'What your keys did' }).click();
		await expect(page.getByRole('heading', { name: 'What your keys did' })).toBeVisible();
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(overflow).toBe(0);
	});
});

test('another time zone changes what today is, and not the days that were logged', async ({
	page,
	request
}) => {
	const username = addPerson(early);
	const common = { unit: '', dueDay: null, missingIsZero: false };
	addTrackers(username, [
		{ ...common, name: 'Water', unit: 'glasses', rule: 'at_least', period: 'day', amount: 8 }
	]);
	const logged = localDay(new Date(), early);
	addEntries(username, 'Water', [[logged, 5]]);
	addMoods(username, [[logged, 7]]);
	const access: Access = { habits: 'read', budgets: 'none', mood: 'read', notes: 'none' };
	using db = openDatabase(databasePath);
	const key = createKey(db, findLogin(db, username)!.id, 'Test', access);
	const askApi = (path: string) =>
		request.get(path, { headers: { authorization: `Bearer ${key}` } });

	await logIn(page, username);
	const water = page.getByLabel('Total for Water', { exact: true });
	await expect(water).toHaveValue('5');
	expect(await (await askApi('/api/day')).json()).toMatchObject({ day: logged });

	await page.goto('/settings');
	const zone = page.getByRole('combobox', { name: 'Time zone' });
	const save = page.getByRole('button', { name: 'Save' });
	await expect(zone).toHaveValue(early);
	await zone.selectOption({ label: 'Pago Pago' });
	await zone.press('Tab');
	await expect(save).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('status')).toHaveText('Saved.');
	await expect(zone).toHaveValue(late);
	const today = localDay(new Date(), late);
	expect(today < logged).toBe(true);
	await expect(page.getByText(/^It’s .* in Pacific\/Pago Pago\.$/)).toContainText(
		formatTime(Date.now(), late).split(' at ')[0]
	);

	// Today is a day without anything logged, and the one that was logged hasn't come yet.
	await page.goto('/');
	await expect(water).toHaveValue('');
	await expect(page.locator('.mood .title small')).toHaveText(
		/^\s*0 of \d+\s+days? logged\s+this month/
	);
	expect((await page.request.get(`/?day=${logged}`)).status()).toBe(404);
	expect((await page.goto('/progress'))?.status()).toBe(200);
	expect(await (await askApi('/api/day')).json()).toMatchObject({ day: today, mood: null });
	expect((await askApi(`/api/day?day=${logged}`)).status()).toBe(404);

	// It's all still there once that day comes.
	await page.goto('/settings');
	await zone.selectOption(early);
	await save.click();
	await expect(page.getByRole('status')).toHaveText('Saved.');
	await page.goto(`/?day=${logged}`);
	await expect(water).toHaveValue('5');
	await expect(page.getByRole('radio', { checked: true })).toHaveValue('7');
});

test('trackers stay on their pages when another time zone makes it the day before', async ({
	page
}) => {
	const username = addPerson('Pacific/Kiritimati');
	const common = { unit: '', dueDay: null, missingIsZero: false };
	addTrackers(
		username,
		[
			{ ...common, name: 'Water', unit: 'glasses', rule: 'at_least', period: 'day', amount: 8 },
			{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'week', amount: 50 },
			{ ...common, name: 'Bike', unit: '$', rule: 'reach', period: null, amount: 900 }
		],
		localDay(new Date(), 'Pacific/Kiritimati')
	);
	await logIn(page, username);
	await page.goto('/settings');
	await page.getByRole('combobox', { name: 'Time zone' }).selectOption('Pacific/Pago_Pago');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page.getByRole('status')).toHaveText('Saved.');
	await page.goto('/');
	await expect(page.getByLabel('Total for Water', { exact: true })).toBeVisible();
	await page.getByLabel('Total for Snacks', { exact: true }).fill('12');
	await page.getByRole('button', { name: 'Save total for Snacks' }).click();
	await expect(page.getByRole('status')).toContainText('Snacks: $12');
	await page.goto('/goals');
	await expect(page.getByRole('heading', { name: 'Bike' })).toBeVisible();
});

test('only a time zone from the list is accepted', async ({ page, baseURL }) => {
	await logIn(page, addPerson('Europe/Paris'));
	for (const timeZone of ['', 'Paris', '+01:00', 'Europe/Nowhere']) {
		const answer = await page.request.post('/settings?/setTimeZone', {
			form: { timeZone },
			headers: { origin: baseURL!, accept: 'text/html' }
		});
		expect(answer.status()).toBe(400);
		expect(await answer.text()).toContain('Choose a time zone from the list.');
	}
	await page.goto('/settings');
	await expect(page.getByRole('combobox', { name: 'Time zone' })).toHaveValue('Europe/Paris');
});

test('the colours of the scores are the person’s own, also for past days', async ({
	page,
	browser
}) => {
	const username = addPerson();
	const other = addPerson();
	const day = addDays(new Date().toISOString().slice(0, 10), -1);
	for (const name of [username, other]) addMoods(name, [[day, 10]]);
	/** The colour of that day in the month. */
	const colour = async (page: Page) => {
		await page.goto(`/progress?day=${day}`);
		return page
			.locator('.mood b')
			.first()
			.evaluate((score) => getComputedStyle(score).backgroundColor);
	};
	await logIn(page, username);
	const before = await colour(page);
	await page.goto('/settings');
	const blue = page.getByRole('button', { name: 'Blue to yellow' });
	await blue.press('Enter');
	await expect(blue).toHaveAttribute('aria-pressed', 'true');
	await expect(blue).toBeFocused();
	expect(await colour(page)).toBe('rgb(254, 232, 56)');

	const { origin } = new URL(page.url());
	const wrong = await page.request.post('/settings?/setScoreSet', {
		form: { set: 'pastel' },
		headers: { origin, accept: 'text/html' }
	});
	expect(wrong.status()).toBe(400);
	expect(await wrong.text()).toContain('Choose one of the colours.');

	// It's kept on another device, and is only theirs.
	for (const [name, expected] of [
		[username, 'rgb(254, 232, 56)'],
		[other, before]
	]) {
		const context = await browser.newContext({ javaScriptEnabled: false });
		const device = await context.newPage();
		await logIn(device, name);
		expect(await colour(device)).toBe(expected);
		await context.close();
	}
});

test('everything can be downloaded, and as tables', async ({ page }) => {
	const username = addPerson();
	const common = { unit: 'cups', dueDay: null, missingIsZero: false };
	addTrackers(username, [
		{ ...common, name: '=Tea, green', rule: 'at_least', period: 'day', amount: 2 }
	]);
	const day = new Date().toISOString().slice(0, 10);
	addEntries(username, '=Tea, green', [[day, 1.5]]);
	await logIn(page, username);
	await page.goto('/settings');
	const download = async (name: string) => {
		const waiting = page.waitForEvent('download');
		await page.getByRole('link', { name }).click();
		const file = await waiting;
		return { name: file.suggestedFilename(), text: await readFile(await file.path(), 'utf8') };
	};
	const json = await download('Everything JSON');
	expect(json.name).toBe(`pillar-everything-${day}.json`);
	expect(JSON.parse(json.text)).toMatchObject({
		exportedOn: day,
		user: [{ username }],
		tracker: [{ name: '=Tea, green' }],
		entry: [{ day, amount: 1.5 }]
	});
	const csv = await download('Logged amounts');
	expect(csv.name).toBe(`pillar-amounts-${day}.csv`);
	expect(csv.text).toBe(
		`\uFEFFday,tracker,amount,unit,sent_by\r\n${day},"'=Tea, green",1.5,cups,\r\n`
	);
	expect((await page.request.get('/settings/export/session.csv')).status()).toBe(404);
});

for (const javaScriptEnabled of [true, false]) {
	test.describe(`deleting everything with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('it takes the password, and starts over', async ({ page }) => {
			const username = addPerson();
			const today = new Date().toISOString().slice(0, 10);
			const common = { unit: '', period: 'day', dueDay: null, missingIsZero: false } as const;
			addTrackers(username, [{ ...common, name: 'Read', rule: 'at_least', amount: 1 }]);
			addEntries(username, 'Read', [
				[addDays(today, -1), 1],
				[today, 1]
			]);
			addMoods(username, [[today, 7]]);
			await logIn(page, username);
			await page.goto('/settings');
			await page.getByRole('link', { name: 'Delete all your data' }).click();
			await expect(page.getByRole('main').getByRole('listitem')).toHaveText([
				'1 habit, goal or budget',
				'2 logged amounts',
				'1 mood',
				...['0 to-dos', '0 entries in the log', '0 access keys', '0 invitations']
			]);
			await expect(page.getByRole('link', { name: 'Download everything' })).toBeVisible();
			const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
			expect(scrollWidth).toBe(clientWidth);

			const field = page.getByLabel('Your password');
			const confirm = page.getByRole('button', { name: 'Delete everything' });
			await field.fill('not it');
			await confirm.click();
			await expect(page.getByRole('alert')).toContainText('Nothing was deleted');
			await expect(page.getByText('2 logged amounts')).toBeVisible();

			await field.fill(password);
			await confirm.click();
			await expect(page.getByRole('status')).toContainText('Everything is deleted.');
			await page.getByRole('link', { name: 'Start over' }).click();
			await expect(page).toHaveURL('/');
			await expect(page.getByText('Read', { exact: true })).toHaveCount(0);
		});
	});
}
