import { expect, test } from 'vitest';
import { openDatabase } from './open.ts';
import { addUser } from './user.ts';
import { getWeeklyChange, setWeeklyChange } from './weekly-change.ts';

test('each person has one change at a time', () => {
	using db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	const [robin, sam] = [1, 2];
	const monday = '2026-07-06';

	expect(getWeeklyChange(db, robin, monday)).toBe('');
	setWeeklyChange(db, robin, monday, 'Walk after lunch');
	setWeeklyChange(db, robin, monday, 'Walk before lunch');
	expect(getWeeklyChange(db, robin, monday)).toBe('Walk before lunch');
	expect(getWeeklyChange(db, sam, monday)).toBe('');

	setWeeklyChange(db, sam, monday, '');
	expect(getWeeklyChange(db, robin, monday)).toBe('Walk before lunch');
	setWeeklyChange(db, robin, monday, '');
	expect(getWeeklyChange(db, robin, monday)).toBe('');
});

test('a change stays until it is replaced or cleared, and earlier weeks keep theirs', () => {
	using db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	const robin = 1;
	const mondays = ['2026-06-29', '2026-07-06', '2026-07-13', '2026-07-20', '2026-07-27'];

	setWeeklyChange(db, robin, '2026-07-06', 'Walk after lunch');
	setWeeklyChange(db, robin, '2026-07-20', 'Read in bed');
	const changes = () => mondays.map((monday) => getWeeklyChange(db, robin, monday));
	expect(changes()).toEqual([
		'',
		'Walk after lunch',
		'Walk after lunch',
		'Read in bed',
		'Read in bed'
	]);

	setWeeklyChange(db, robin, '2026-07-27', '');
	expect(changes()).toEqual(['', 'Walk after lunch', 'Walk after lunch', 'Read in bed', '']);
	expect(getWeeklyChange(db, robin, '2026-08-03')).toBe('');
});
