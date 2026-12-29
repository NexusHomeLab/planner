import { expect, test, type Page } from '@playwright/test';
import { addDays } from '#lib/day.ts';
import { formatWeekday } from '#lib/format.ts';
import { addPerson, logIn } from './person.ts';

/** The closed field, which says what's chosen. */
const field = (page: Page, title: string) =>
	page.locator('summary').and(page.getByLabel(new RegExp(`^${title}: `)));
const says = (title: string, ...names: string[]) =>
	`${title}: ${names.join(', ') || 'nothing chosen'}`;
const panel = (page: Page, title: string) => page.getByRole('group', { name: title, exact: true });
const search = (page: Page, title: string) =>
	page.getByRole('textbox', { name: `Search or create: ${title}` });

const yesterday = addDays(new Date().toISOString().slice(0, 10), -1);

test('a mood can be saved, changed and removed', async ({ page }) => {
	await logIn(page, addPerson());
	await expect(page.getByText('0 of')).toContainText('this month have a mood');
	await expect(page.getByRole('button', { name: 'Remove mood' })).toBeHidden();

	await page.locator('.moods').getByText('3', { exact: true }).click();
	await field(page, 'Feelings').click();
	await page.getByRole('checkbox', { name: 'Anxious' }).check();
	await page.getByRole('checkbox', { name: 'Lonely' }).check();
	await page.keyboard.press('Escape');
	await field(page, 'What shaped the day').click();
	await page.getByRole('checkbox', { name: 'Tired' }).check();
	// A tap elsewhere closes it too.
	await page.getByRole('heading', { level: 1 }).click();
	await page.getByLabel('One line about today').fill('An invented line');
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await expect(page.getByText('1 of')).toContainText('this month have a mood');

	await page.reload();
	await expect(page.getByRole('radio', { name: 'Mood 3 of 10' })).toBeChecked();
	await expect(field(page, 'Feelings')).toHaveAccessibleName(says('Feelings', 'Lonely', 'Anxious'));
	await expect(field(page, 'What shaped the day')).toHaveAccessibleName(
		says('What shaped the day', 'Tired')
	);
	await expect(page.getByLabel('One line about today')).toHaveValue('An invented line');

	await page.locator('.moods').getByText('8', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await page.reload();
	await expect(page.getByRole('radio', { name: 'Mood 8 of 10' })).toBeChecked();
	await expect(page.getByText('1 of')).toBeVisible();

	await page.getByRole('button', { name: 'Remove mood' }).click();
	await expect(page.getByText('0 of')).toBeVisible();
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
	await expect(page.getByLabel('One line about today')).toHaveValue('');
});

test('yesterday has its own mood', async ({ page }) => {
	await logIn(page, addPerson());
	await page.locator('.moods').getByText('10', { exact: true }).click();
	await page.goto(`/?day=${yesterday}`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(formatWeekday(yesterday));
	await expect(page.getByText('0 of')).toContainText('month have a mood');
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
	await page.locator('.moods').getByText('1', { exact: true }).click();
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByRole('status')).toContainText('Mood saved.');
	await page.getByRole('link', { name: 'Today', exact: true }).click();
	await expect(page).toHaveURL('/');
	await expect(page.locator('input[type=radio]:checked')).toHaveCount(0);
});

test('a bad mood, a day to come and too long tags are refused', async ({ page, baseURL }) => {
	await logIn(page, addPerson());
	const send = async (path: string, form: Record<string, string>) =>
		(await page.request.post(path, { form, headers: { origin: baseURL! } })).status();
	expect(await send('/?/setMood', { mood: '11' })).toBe(400);
	expect(await send('/?/setMood&day=2999-01-01', { mood: '3' })).toBe(404);
	expect(await send('/?/removeMood&day=2999-01-01', {})).toBe(404);
	expect(await send('/?/setLabels', { kind: 'tag', added: 'x'.repeat(31) })).toBe(400);
	await page.reload();
	await expect(page.getByText('0 of')).toBeVisible();
	await field(page, 'What shaped the day').click();
	await expect(page.getByRole('checkbox')).toHaveCount(6);
});

test('a feeling can be renamed, removed and brought back', async ({ page }) => {
	await logIn(page, addPerson());
	await page.locator('.moods').getByText('5', { exact: true }).click();
	await field(page, 'Feelings').click();
	await page.getByRole('checkbox', { name: 'Sad' }).check();
	await page.keyboard.press('Escape');
	await page.getByRole('button', { name: 'Save mood' }).click();
	await expect(page.getByText('Mood saved.')).toBeVisible();

	// What isn't saved yet stays while the list changes.
	await page.getByLabel('One line about today').fill('Not saved yet');
	await field(page, 'Feelings').click();
	await page.getByRole('checkbox', { name: 'Calm' }).check();
	await page.getByRole('button', { name: 'Edit Sad' }).click();
	await page.getByLabel('New name for Sad').fill('Down');
	await page.getByLabel('New name for Sad').press('Enter');
	await expect(page.getByRole('checkbox', { name: 'Down' })).toBeChecked();
	await expect(page.getByRole('checkbox', { name: 'Calm' })).toBeChecked();
	await expect(page.getByLabel('One line about today')).toHaveValue('Not saved yet');

	await page.getByRole('button', { name: 'Edit Happy' }).click();
	await page.getByRole('button', { name: 'Remove', exact: true }).click();
	await expect(page.getByRole('checkbox', { name: 'Happy' })).toHaveCount(0);

	// Taken off the list, it's still on the day that has it.
	await page.getByRole('button', { name: 'Edit Down' }).click();
	await page.getByRole('button', { name: 'Remove', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Edit Down' })).toHaveCount(0);
	await expect(page.getByRole('checkbox', { name: 'Down' })).toBeChecked();
	await page.getByRole('button', { name: 'Edit Calm' }).click();
	await page.getByLabel('New name for Calm').fill('Down');
	await page.getByRole('button', { name: 'Rename' }).click();
	await expect(page.getByText('Past days already use “Down”.')).toBeVisible();
	await page.keyboard.press('Escape');

	// Typed again in other letters, it's the same one and not a second one.
	await search(page, 'Feelings').fill('DOWN');
	await page.getByRole('button', { name: 'Create “DOWN”' }).click();
	await expect(page.getByRole('button', { name: 'Edit DOWN' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'down' })).toHaveCount(1);
	await expect(search(page, 'Feelings')).toHaveValue('');
	await search(page, 'Feelings').fill('happy');
	await search(page, 'Feelings').press('Enter');
	await expect(page.getByRole('checkbox', { name: 'happy' })).toBeChecked();

	await page.goto('/progress');
	await expect(page.getByText('Mood 5 of 10, DOWN')).toBeVisible();
});

test('feelings are chosen, removed, searched and added with the keyboard', async ({ page }) => {
	await logIn(page, addPerson());
	const closed = field(page, 'Feelings');
	const status = panel(page, 'Feelings').getByRole('status');
	const below = page.getByRole('button', { name: 'Save mood' });
	await expect(page.getByRole('checkbox')).toHaveCount(0);
	expect((await closed.boundingBox())!.height).toBeGreaterThanOrEqual(44);

	const lineAt = () => below.evaluate((line) => line.getBoundingClientRect().top + scrollY);
	const line = await lineAt();
	await closed.press('Enter');
	await expect(page.getByRole('checkbox')).toHaveCount(12);
	expect(await lineAt()).toBe(line);
	await expect(page.locator('.panel:focus, .search:focus')).toHaveCount(1);
	// With a touch screen the list comes first, and the arrow leads to the text field.
	if (page.viewportSize()!.width === 375) await page.keyboard.press('ArrowDown');
	await expect(search(page, 'Feelings')).toBeFocused();
	await page.keyboard.type('an');
	await expect(page.getByRole('checkbox')).toHaveCount(1);
	await expect(status).toHaveText('1 match. Enter chooses Anxious.');
	await expect(page.getByRole('button', { name: 'Create “an”' })).toBeVisible();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('button', { name: 'Remove Anxious' })).toBeVisible();

	// The arrows go through the rows, and Enter there chooses instead of saving the mood.
	await page.keyboard.press('ArrowDown');
	await expect(page.getByRole('checkbox', { name: 'Happy' })).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('checkbox', { name: 'Excited' })).toBeChecked();
	await page.keyboard.press('ArrowUp');
	await page.keyboard.press('ArrowUp');
	await expect(search(page, 'Feelings')).toBeFocused();

	await page.keyboard.type('  Quite   proud ');
	await expect(status).toHaveText('0 matches. Enter creates Quite proud.');
	await page.keyboard.press('Enter');
	await expect(page.getByRole('checkbox', { name: 'Quite proud' })).toBeChecked();
	await expect(search(page, 'Feelings')).toHaveValue('');
	await page.keyboard.type('quite PROUD');
	await expect(page.getByRole('button', { name: /^Create/ })).toHaveCount(0);
	// Chosen already, so it stays.
	await page.keyboard.press('Enter');
	await expect(search(page, 'Feelings')).toHaveValue('');
	await expect(page.getByRole('checkbox', { name: 'Quite proud' })).toBeChecked();

	await page.getByRole('button', { name: 'Remove Excited' }).press('Enter');
	await page.keyboard.press('Escape');
	await expect(closed).toBeFocused();
	await expect(closed).toHaveAccessibleName(says('Feelings', 'Anxious', 'Quite proud'));
	await closed.press('Enter');
	await expect(page.locator('.panel:focus, .search:focus')).toHaveCount(1);
	await search(page, 'Feelings').press('Shift+Tab');
	await page.getByRole('button', { name: 'Remove Anxious' }).press('Shift+Tab');
	await expect(page.getByRole('checkbox')).toHaveCount(0);
	await expect(page.getByRole('radio', { name: 'Mood 5 of 10' })).not.toBeChecked();
});

test('a list can’t get too long names or too many', async ({ page }) => {
	await logIn(page, addPerson());
	await page.request.post('/?/setLabels', {
		form: { kind: 'tag', added: Array.from({ length: 24 }, (_, i) => `Tag ${i}`).join('\n') },
		headers: { origin: new URL(page.url()).origin }
	});
	await page.reload();
	await field(page, 'What shaped the day').click();
	// The whole panel can be seen, also above the menu of a phone.
	const inView = async () => {
		const box = (await panel(page, 'What shaped the day').boundingBox())!;
		const { height, width } = page.viewportSize()!;
		return box.y >= 0 && box.y + box.height <= height - (width === 375 ? 60 : 0);
	};
	await expect.poll(inView).toBe(true);
	const input = search(page, 'What shaped the day');
	await expect(input).toHaveAttribute('maxlength', '30');
	await input.fill('One more');
	await input.press('Enter');
	await expect(page.getByText('A list can have at most 30 names.')).toBeVisible();
	// It can be shortened and tried again.
	await expect(input).toHaveValue('One more');

	// A long list scrolls by itself, and nothing goes past the side.
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflow).toBe(0);
	const last = page.getByRole('checkbox', { name: 'Tag 23' });
	await input.fill('');
	await last.check();
	await expect(page.getByRole('button', { name: 'Remove Tag 23' })).toBeVisible();
	await page.getByRole('heading', { level: 1 }).click();
	await expect(last).toBeHidden();
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });

	test('a mood can be saved with the keyboard and removed', async ({ page }) => {
		await logIn(page, addPerson());
		await page.getByRole('radio', { name: 'Mood 5 of 10' }).focus();
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('Enter');
		await expect(page.getByRole('radio', { name: 'Mood 6 of 10' })).toBeChecked();
		await expect(page.getByText('1 of')).toBeVisible();
		await page.getByRole('button', { name: 'Remove mood' }).click();
		await expect(page.getByText('0 of')).toBeVisible();
	});

	test('everything on the list can be chosen, and names changed in a form', async ({ page }) => {
		await logIn(page, addPerson());
		await page.getByRole('radio', { name: 'Mood 5 of 10' }).check({ force: true });
		await field(page, 'Feelings').click();
		await expect(page.getByRole('checkbox')).toHaveCount(12);
		await page.getByRole('checkbox', { name: 'Hopeless' }).check();
		await field(page, 'Feelings').click();
		await field(page, 'What shaped the day').click();
		await page.getByRole('checkbox', { name: 'Outside' }).check();
		await field(page, 'What shaped the day').click();
		await page.getByRole('button', { name: 'Save mood' }).click();
		await expect(field(page, 'Feelings')).toHaveAccessibleName(says('Feelings', 'Hopeless'));

		await page.getByText('Edit feelings').click();
		await page.getByLabel('Name of Hopeless').fill('Low');
		await page.getByRole('textbox', { name: 'Add more, one per line' }).fill('Bored\nProud');
		await page.locator('details[open]').getByRole('button', { name: 'Save' }).click();
		await expect(field(page, 'Feelings')).toHaveAccessibleName(says('Feelings', 'Low'));
		await field(page, 'Feelings').click();
		await expect(page.getByRole('checkbox')).toHaveCount(14);
	});

	test('saving tags stays on the same day', async ({ page }) => {
		await logIn(page, addPerson());
		await page.goto(`/?day=${yesterday}`);
		await page.getByText('Edit tags').click();
		await page.locator('details[open]').getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toContainText('Tags saved.');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(formatWeekday(yesterday));
	});
});
