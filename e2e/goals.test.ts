import { expect, test } from '@playwright/test';
import { addDays } from '../src/lib/day.ts';
import { formatDay, formatNear } from '../src/lib/format.ts';
import { addEntries, addPerson, addTrackers, logIn } from './person.ts';

const today = new Date().toISOString().slice(0, 10);
const goal = { rule: 'reach', period: null, unit: '', dueDay: null, missingIsZero: false } as const;

for (const javaScriptEnabled of [true, false]) {
	test.describe(`goals with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('a step is checked off and taken back', async ({ page }) => {
			const username = addPerson();
			const steps = ['Choose the dates', 'Book the train'];
			addTrackers(username, [{ ...goal, name: 'Trip', dueDay: addDays(today, 1), steps }], today);
			await logIn(page, username);
			await page.getByRole('link', { name: 'Goals', exact: true }).click();
			await expect(page).toHaveURL('/goals');
			await expect(page.getByText('1 under way')).toBeVisible();

			const trip = page.getByRole('region', { name: 'Trip' });
			await expect(trip).toContainText('0 of 2 steps.');
			await expect(trip).toContainText('1 day left.');
			const step = trip.getByRole('checkbox', { name: 'Book the train' });
			await step.click();
			await expect(step).toBeChecked();
			await expect(trip).toContainText('1 of 2 steps.');
			await step.click();
			await expect(step).not.toBeChecked();
			await expect(trip).toContainText('0 of 2 steps.');
		});

		test('an amount is added to an earlier day, and undone', async ({ page }) => {
			const username = addPerson();
			const [start, yesterday] = [addDays(today, -30), addDays(today, -1)];
			addTrackers(username, [{ ...goal, name: 'Bike', unit: '$', amount: 900 }], start);
			addEntries(username, 'Bike', [
				[yesterday, 100],
				[today, 50]
			]);
			await logIn(page, username);
			await page.goto('/goals');
			const bike = page.getByRole('region', { name: 'Bike' });
			await bike.getByText('Log for an earlier day').click();
			const day = bike.getByLabel('Day', { exact: true });
			await expect(day).toHaveValue(yesterday);
			await expect(day).toHaveAttribute('min', start);
			await expect(day).toHaveAttribute('max', yesterday);
			await bike.getByLabel('Check-in', { exact: true }).fill('+25.5');
			await bike.getByRole('button', { name: 'Save', exact: true }).click();
			await expect(page.getByRole('status')).toContainText(
				`Bike: $125.50 on ${formatNear(yesterday, today)}`
			);
			await expect(bike).toContainText('$175.50 of $900.');
			await page.getByRole('button', { name: 'Undo' }).click();
			await expect(bike).toContainText('$150 of $900.');
		});

		test('a step finished on an earlier day has that day', async ({ page }) => {
			const username = addPerson();
			const yesterday = addDays(today, -1);
			const steps = ['Dates', 'Train'];
			addTrackers(username, [{ ...goal, name: 'Trip', steps }], addDays(today, -5));
			await logIn(page, username);
			await page.goto('/goals');
			const trip = page.getByRole('region', { name: 'Trip' });
			const finish = async (name: string) => {
				// Without JavaScript the page opens again with this closed.
				const day = trip.getByLabel('Day', { exact: true });
				if (!(await day.isVisible())) await trip.getByText('Log for an earlier day').click();
				await trip.getByLabel('Finished step').selectOption(name);
				await trip.getByRole('button', { name: 'Save' }).click();
			};
			await finish('Train');
			await expect(trip.getByRole('checkbox', { name: 'Train' })).toBeChecked();
			// The last one makes it a star of yesterday, which can still be undone.
			await finish('Dates');
			await expect(trip).toHaveCount(0);
			await expect(page.getByRole('region', { name: 'Reached' })).toContainText(
				formatDay(yesterday)
			);
			await page.getByRole('button', { name: 'Undo' }).click();
			await expect(trip).toContainText('1 of 2 steps.');
		});

		test('a new total is saved as today’s difference, also when it’s lower', async ({ page }) => {
			const username = addPerson();
			addTrackers(
				username,
				[{ ...goal, name: 'Bike', unit: '$', amount: 900, dueDay: addDays(today, 60) }],
				addDays(today, -30)
			);
			addEntries(username, 'Bike', [[addDays(today, -3), 450]]);
			await logIn(page, username);
			await page.goto('/goals');
			const bike = page.getByRole('region', { name: 'Bike' });
			await expect(bike).toContainText('$450 of $900.');
			await expect(bike).toContainText('$450 to go');
			await expect(bike).toContainText('$300, so $150 ahead');
			await expect(bike).toContainText(/Next milestone\s*\$/);

			const field = bike.getByLabel('Check in today');
			const save = bike.getByRole('button', { name: 'Save check-in for Bike' });
			await field.fill('250.5');
			await save.click();
			await expect(page.getByRole('status')).toContainText('Bike: $250.50');
			await expect(bike).toContainText('$300, so $49.50 behind');
			await expect(field).toHaveValue('');
			await expect(bike).toContainText(/Highest so far\s*\$450/);

			await page.getByRole('button', { name: 'Undo' }).click();
			await expect(bike).toContainText('$450 of $900.');
			await expect(bike).not.toContainText('Highest so far');

			await field.fill('1000');
			await save.click();
			await expect(page.getByRole('link', { name: 'Bike $1,000 of $900' })).toBeVisible();
			await expect(bike).toContainText('Reached today. It’s a star under Other now.');
			await expect(bike).not.toContainText('Next milestone');
		});
	});
}

test('check-ins add up in a line and in a table', async ({ page }) => {
	const username = addPerson();
	const dueDay = addDays(today, 60);
	addTrackers(
		username,
		[{ ...goal, name: 'Bike', unit: '$', amount: 900, dueDay, steps: ['Try one', 'Buy a lock'] }],
		addDays(today, -30)
	);
	addEntries(username, 'Bike', [
		[addDays(today, -20), 200],
		[addDays(today, -3), 250]
	]);
	await logIn(page, username);
	await page.goto('/goals');
	const bike = page.getByRole('region', { name: 'Bike' });
	const field = bike.getByLabel('Check in today');
	const save = bike.getByRole('button', { name: 'Save check-in for Bike' });
	const chart = bike.getByRole('img', { name: 'now, after' });
	await expect(chart).toHaveAccessibleName(/^\$450 now, after 2 days with a change, towards \$900/);

	await field.fill('-50');
	await save.click();
	await expect(chart).toHaveAccessibleName(/^\$400 now, after 3 days/);
	await field.fill('+ $1,000');
	await save.click();
	await expect(chart).toHaveAccessibleName(/^\$1,400 now, after 3 days/);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(chart).toHaveAccessibleName(/^\$400 now/);
	await bike.getByText('All days as a table').click();
	await expect(bike.getByRole('row')).toHaveText([
		/Day\s*Change\s*Total/,
		/−\$50\s*\$400/,
		/\+\$250\s*\$450/,
		/\+\$200\s*\$200/
	]);

	// Nothing is saved, and what was typed stays.
	await field.fill('-500');
	await save.click();
	await expect(page.getByRole('status')).toContainText('There’s $400');
	await expect(field).toHaveValue('-500');

	// The steps are a checklist, and don't change the total.
	await bike.getByRole('checkbox', { name: 'Try one' }).click();
	await expect(bike.getByRole('checkbox', { name: 'Try one' })).toBeChecked();
	await expect(bike).toContainText('$400 of $900.');
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
});

for (const javaScriptEnabled of [true, false]) {
	test.describe(`a measured number with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('it’s set up, measured and cleared', async ({ page }) => {
			await logIn(page, addPerson());
			await page.goto('/trackers?kind=goal');
			await expect(page.getByLabel('Starts at')).toBeHidden();
			await page.getByRole('radio', { name: 'Reach a number' }).check();
			await page.getByLabel('Name').fill('Weight');
			await page.getByLabel('Starts at').fill('190');
			await page.getByLabel('Amount', { exact: true }).fill('175');
			await page.getByLabel('Unit').fill('lb');
			await page.getByRole('button', { name: 'Start' }).click();
			await expect(page.getByText('From 190 lb to 175 lb')).toBeVisible();

			await page.goto('/goals');
			const weight = page.getByRole('region', { name: 'Weight' });
			await expect(weight).toContainText('Nothing measured, from 190 lb to 175 lb.');
			const field = weight.getByLabel('Measured today');
			const save = weight.getByRole('button', { name: 'Save measurement for Weight' });
			await field.fill('184');
			await save.click();
			await expect(weight).toContainText('184 lb, from 190 lb to 175 lb.');
			await expect(weight).toContainText('40% of the way');
			await expect(field).toHaveValue('184');
			// It replaces the one before it.
			await field.fill('187');
			await save.click();
			await expect(weight).toContainText('20% of the way');
			await field.fill('');
			await save.click();
			await expect(weight).toContainText('Nothing measured');
			await expect(field).toHaveValue('');

			await field.fill('174.5');
			await save.click();
			await expect(weight).toContainText('Reached today. It’s a star under Other now.');
		});
	});
}

test('a measured number has points, an average and earlier days', async ({ page }) => {
	const username = addPerson();
	const [yesterday, dueDay] = [addDays(today, -1), addDays(today, 30)];
	addTrackers(
		username,
		[{ ...goal, name: 'Weight', unit: 'lb', start: 190, amount: 175, dueDay }],
		addDays(today, -30)
	);
	addEntries(username, 'Weight', [
		[addDays(today, -3), 188],
		[today, 184]
	]);
	await logIn(page, username);
	await page.goto('/goals');
	const weight = page.getByRole('region', { name: 'Weight' });
	const chart = weight.getByRole('img', { name: 'now, after' });
	await expect(chart).toHaveAccessibleName(
		/^184 lb now, after 2 days with a measurement, towards 175 lb/
	);
	await expect(weight).toContainText('182.5 lb, so 1.5 lb behind');
	// What it says about a day stays inside the page.
	const plot = (await weight.locator('.plot').boundingBox())!;
	for (const share of [0.02, 0.5, 0.98]) {
		await page.mouse.move(plot.x + plot.width * share, plot.y + 50);
		const tip = (await weight.locator('.tip').boundingBox())!;
		expect(tip.x).toBeGreaterThanOrEqual(plot.x - 1);
		expect(tip.x + tip.width).toBeLessThanOrEqual(plot.x + plot.width + 1);
	}
	await weight.getByText('Log for an earlier day').click();
	await expect(weight.getByLabel('Day', { exact: true })).toHaveValue(yesterday);
	await weight.getByLabel('Measured', { exact: true }).fill('183');
	await weight.getByRole('button', { name: 'Save', exact: true }).click();
	await weight.getByText('All days as a table').click();
	await expect(weight.getByRole('row')).toHaveText([
		/Day\s*Measured\s*7-day average/,
		/184 lb\s*185 lb/,
		/183 lb\s*185.5 lb/,
		/188 lb\s*188 lb/
	]);
	await page.goto('/progress');
	await expect(page.getByText('184 lb, from 190 lb to 175 lb')).toBeVisible();
	await expect(page.getByText('40%')).toBeVisible();
	const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
	expect(scrollWidth).toBe(clientWidth);
});

test('a goal with steps can get an amount later', async ({ page }) => {
	const username = addPerson();
	const steps = ['Open an account', 'Save the first month'];
	addTrackers(username, [{ ...goal, name: 'Fund', steps }], addDays(today, -30));
	await logIn(page, username);
	await page.goto('/trackers');
	await page.getByRole('link', { name: 'Fund', exact: true }).click();
	await page.getByLabel('Amount (optional)').fill('10000');
	await page.getByLabel('Unit').fill('$');
	await page.getByRole('button', { name: 'Save' }).click();
	await expect(page).toHaveURL('/trackers');
	await page.goto('/goals');
	const fund = page.getByRole('region', { name: 'Fund' });
	await expect(fund).toContainText('$0 of $10,000.');
	await expect(fund.getByRole('checkbox')).toHaveCount(2);
});

test('a goal that started today has no earlier day', async ({ page }) => {
	const username = addPerson();
	addTrackers(username, [{ ...goal, name: 'Books', amount: 10 }], today);
	await logIn(page, username);
	await page.goto('/goals');
	await expect(page.getByRole('region', { name: 'Books' })).toBeVisible();
	await expect(page.getByText('Log for an earlier day')).toHaveCount(0);
});

test('Habits goes back to the week someone came from', async ({ page }) => {
	await logIn(page, addPerson());
	const link = (name: string) => page.getByRole('link', { name, exact: true });
	await page.goto('/week');
	await link('Goals').click();
	await expect(page.getByRole('link', { name: 'Add your first goal' })).toBeVisible();
	await link('Habits').click();
	await expect(page).toHaveURL('/week');
	await link('Day').click();
	// The link to Goals looks the same on both pages.
	await expect(page).toHaveURL('/');
	await link('Goals').click();
	await expect(link('Goals')).toHaveAttribute('aria-current', 'true');
	await link('Habits').click();
	await expect(page).toHaveURL('/');
});

test('the due day and the pace are only there for a goal that has them', async ({ page }) => {
	const username = addPerson();
	addTrackers(
		username,
		[
			{ ...goal, name: 'Books', unit: 'books', amount: 10 },
			{ ...goal, name: 'Late', unit: 'km', amount: 100, dueDay: addDays(today, -2) }
		],
		addDays(today, -20)
	);
	await logIn(page, username);
	await page.goto('/goals');
	const books = page.getByRole('region', { name: 'Books' });
	await expect(books).toContainText('0 of 10 books.');
	await expect(books).toContainText('2.5 books');
	await expect(books).not.toContainText('Steady pace');
	const late = page.getByRole('region', { name: 'Late' });
	await expect(late).toContainText('2 days ago.');
	await expect(late).toContainText('100 km, so 100 km behind');
});

for (const count of [1, 2, 3]) {
	test(`${count} goals have their pictures in one row, and the text says the same`, async ({
		page
	}) => {
		const username = addPerson();
		const steps = Array.from({ length: 14 }, (_, i) => `Step ${i + 1}`);
		addTrackers(
			username,
			[
				{ ...goal, name: 'Run', steps: steps.slice(0, 7) },
				{ ...goal, name: 'Bike', unit: '$', amount: 900, dueDay: addDays(today, 90) },
				{ ...goal, name: 'Course', steps }
			].slice(0, count)
		);
		await logIn(page, username);
		await page.goto('/goals');
		const inTop = page.locator('header, .top').locator('li');
		await expect(inTop).toHaveCount(count);
		const tops = await inTop.evaluateAll((all) => all.map((li) => li.getBoundingClientRect().top));
		expect(new Set(tops).size).toBe(1);
		for (const svg of await inTop.locator('svg').all()) {
			await expect(svg).toHaveAttribute('aria-hidden', 'true');
		}
		const { scrollWidth, clientWidth } = await page.evaluate(() => document.documentElement);
		expect(scrollWidth).toBe(clientWidth);

		const run = page.getByRole('link', { name: 'Run 0 of 7 steps' });
		await run.press('Enter');
		await expect(page.getByRole('region', { name: 'Run' })).toBeFocused();
		await page.getByRole('checkbox', { name: 'Step 1', exact: true }).first().click();
		await expect(inTop.first().locator('.stone:not(.off):visible')).toHaveCount(1);
		await expect(page.getByRole('link', { name: 'Run 1 of 7 steps' })).toBeVisible();
	});
}

for (const javaScriptEnabled of [true, false]) {
	test.describe(`missed dates with JavaScript: ${javaScriptEnabled}`, () => {
		test.use({ javaScriptEnabled });

		test('a late step says until when, and finishing it repairs the arch', async ({ page }) => {
			const username = addPerson();
			// Steps are due 3 days ago, in 7 days and in 17 days.
			const run = {
				...goal,
				name: 'Run',
				dueDay: addDays(today, 17),
				steps: ['1 km', '2 km', '3 km']
			};
			addTrackers(username, [run], addDays(today, -13));
			await logIn(page, username);
			await page.goto('/goals');
			const region = page.getByRole('region', { name: 'Run' });
			await expect(page.getByRole('link', { name: 'Run 0 of 3 steps, 1 late' })).toBeVisible();
			const text = `Was due on ${formatNear(addDays(today, -3), today)}. Finish it by ${formatNear(addDays(today, 4), today)}, or the arch falls.`;
			await expect(region).toContainText(text);

			const step = page.getByRole('checkbox', { name: '1 km' });
			await step.click();
			await expect(page.getByRole('link', { name: 'Run 1 of 3 steps' })).toBeVisible();
			await expect(region).not.toContainText('Was due on');
			await step.click();
			await expect(region).toContainText(text);
		});

		test('a fallen goal is rebuilt with a new due day', async ({ page }) => {
			const username = addPerson();
			const trip = { ...goal, name: 'Trip', dueDay: addDays(today, 10), steps: ['Dates', 'Train'] };
			addTrackers(username, [trip], addDays(today, -28));
			await logIn(page, username);
			await page.goto('/goals');
			const region = page.getByRole('region', { name: 'Trip' });
			const fell = `Fell on ${formatNear(addDays(today, -1), today)}`;
			await expect(page.getByRole('link', { name: `Trip ${fell}` })).toBeVisible();
			await expect(region).toContainText(`${fell}. 0 of 2 steps were done, and they’re kept.`);
			await expect(region).toContainText('“Dates” was due on');
			await expect(region.getByRole('checkbox')).toHaveCount(0);

			await region.getByLabel('New due day').fill(addDays(today, 20));
			await region.getByRole('button', { name: 'Rebuild' }).click();
			await expect(page.getByRole('link', { name: 'Trip 0 of 2 steps' })).toBeVisible();
			await expect(region).toContainText(`By ${formatNear(addDays(today, 10), today)}`);
			await region.getByRole('checkbox', { name: 'Dates' }).click();
			await expect(region.getByRole('checkbox', { name: 'Dates' })).toBeChecked();
		});
	});
}

test('a reached goal stays for the day, and then it’s only in the list', async ({ page }) => {
	const username = addPerson();
	const money = { ...goal, unit: '$', area: 'Money' };
	addTrackers(username, [{ ...money, name: 'Bike', amount: 900 }], addDays(today, -40));
	addTrackers(username, [{ ...money, name: 'First $100', amount: 100 }], addDays(today, -40));
	addEntries(username, 'First $100', [[addDays(today, -1), 100]]);
	await logIn(page, username);
	await page.goto('/goals');
	const reached = page.getByRole('region', { name: 'Reached' });
	await expect(page.getByText('1 under way, 1 reached')).toBeVisible();
	await expect(page.getByRole('region', { name: 'First $100' })).toHaveCount(0);
	await expect(reached.getByRole('heading', { name: 'Money' })).toBeVisible();
	await expect(reached.getByRole('listitem')).toContainText(
		`First $100 ${formatDay(addDays(today, -1))}`
	);

	const bike = page.getByRole('region', { name: 'Bike' });
	await bike.getByLabel('Check in today').fill('900');
	await bike.getByRole('button', { name: 'Save' }).click();
	await expect(bike).toContainText('Reached today. It’s a star under Money now.');
	await expect(page.getByText('None under way, 2 reached')).toBeVisible();
	await expect(reached.getByRole('listitem')).toContainText(['First $100', 'Bike Today']);
	await page.getByRole('button', { name: 'Undo' }).click();
	await expect(page.getByText('1 under way, 1 reached')).toBeVisible();
	await expect(reached.getByRole('listitem')).toHaveCount(1);
});
