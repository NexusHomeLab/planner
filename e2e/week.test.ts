import { expect, test } from '@playwright/test';
import { addDays, periodAround } from '../src/lib/day.ts';
import { formatWeek, formatWeekday } from '../src/lib/format.ts';
import { addEntries, addMoods, addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const [monday] = periodAround(addDays(today, -7), 'week');
const on = (day: number) => addDays(monday, day);
const common = { unit: '', dueDay: null, missingIsZero: false };

for (const javaScriptEnabled of [true, false]) {
	test.describe(`with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });
		test('Day and Week are links, and keep the chosen day', async ({ page }) => {
			await logIn(page, addPerson());
			const heading = page.getByRole('heading', { level: 1 });
			const show = page.getByRole('navigation', { name: 'Show' });
			await expect(show.getByRole('link', { name: 'Day' })).toHaveAttribute('aria-current', 'true');

			await show.getByRole('link', { name: 'Week' }).click();
			await expect(page).toHaveURL('/week');
			await expect(heading).toHaveText(formatWeek(on(7), on(13)));
			await expect(show.getByRole('link', { name: 'Week' })).toHaveAttribute(
				'aria-current',
				'true'
			);
			await expect(page.getByRole('link', { name: 'Next week' })).toHaveCount(0);

			await page.getByRole('link', { name: 'Previous week' }).click();
			await expect(heading).toHaveText(formatWeek(monday, on(6)));
			await show.getByRole('link', { name: 'Day' }).click();
			await expect(heading).toHaveText(formatWeekday(on(6)));
			await show.getByRole('link', { name: 'Week' }).click();
			await page.getByRole('link', { name: 'Next week' }).click();
			await expect(page).toHaveURL('/week');

			await page.goBack();
			await expect(heading).toHaveText(formatWeek(monday, on(6)));
			await page.getByRole('link', { name: 'Pick a week' }).click();
			await page.getByRole('link', { name: 'See that week' }).click();
			await expect(heading).toHaveText(formatWeek(monday, on(6)));
		});
	});
}

test('the week shows what was logged on each day, in words too', async ({ page }) => {
	const username = addPerson();
	addTrackers(
		username,
		[
			{ ...common, name: 'Walk', unit: 'steps', rule: 'at_least', period: 'day', amount: 10000 },
			{ ...common, name: 'Swim', rule: 'at_least', period: 'week', amount: 2 },
			{ ...common, name: 'Snacks', unit: '$', rule: 'under', period: 'day', amount: 5 }
		],
		addDays(monday, -7)
	);
	addTrackers(
		username,
		[{ ...common, name: 'New', rule: 'at_least', period: 'day', amount: 1 }],
		on(2)
	);
	addEntries(username, 'Walk', [
		[on(0), 10400],
		[on(1), 7300]
	]);
	addEntries(username, 'Swim', [
		[on(0), 1],
		[on(3), 1]
	]);
	addEntries(username, 'New', [[on(2), 1]]);
	addEntries(username, 'Snacks', [
		[on(0), 4],
		[on(1), 6]
	]);
	addMoods(username, [
		[on(0), 7],
		[on(1), 8]
	]);
	await logIn(page, username);
	await page.goto(`/week?day=${on(4)}`);

	const row = (name: string) => page.getByRole('region', { name, exact: true });
	const day = (name: string, i: number) => row(name).getByRole('listitem').nth(i);
	await expect(row('Walk')).toContainText('1 of 7 days, 8,850 steps on average');
	await expect(day('Walk', 0)).toContainText('10,400 steps, met');
	await expect(day('Walk', 1)).toContainText('7,300 steps, not met');
	await expect(day('Walk', 2)).toContainText('nothing logged');
	await expect(row('Swim')).toContainText('2 of 2 days');
	await expect(row('Snacks')).toContainText('Under $5 a day, $10 in total');
	await expect(day('Snacks', 1)).toContainText('$6, not met');
	await expect(row('Score')).toContainText('7.5 on average');

	// Before it started there was nothing to miss.
	await expect(day('New', 1)).toContainText('not in use');
	await expect(row('New')).toContainText('1 of 5 days');

	const pillar = (name: string) => page.locator('.temple').getByRole('link', { name });
	await expect(pillar('Walk')).toHaveAccessibleName('Walk 1 of 7 days');
	await expect(pillar('Swim')).toHaveAccessibleName('Swim 2 of 2 that week');
	await pillar('Swim').press('Enter');
	await expect(row('Swim')).toBeFocused();

	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
	const bottoms = await page
		.locator('nav[aria-label=Show] a, .days a')
		.evaluateAll((all) => all.map((a) => Math.round(a.getBoundingClientRect().bottom)));
	expect(new Set(bottoms).size).toBe(1);
});

test('days to come this week are neither met nor missed', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...common, name: 'Read', rule: 'at_least', period: 'day', amount: 1 }]);
	await logIn(page, username);
	await page.goto('/week');
	const gone = (new Date(today).getUTCDay() + 6) % 7;
	const boxes = page.getByRole('region', { name: 'Read' }).getByRole('listitem');
	await expect(boxes).toHaveCount(7);
	await expect(boxes.filter({ hasText: 'still to come' })).toHaveCount(6 - gone);
	await expect(boxes.filter({ hasText: 'nothing logged' })).toHaveCount(gone + 1);
});
