import { expect, test } from 'vitest';
import { openDatabase } from './open.ts';
import { addUser } from './user.ts';
import { getWeeklyChange, setWeeklyChange } from './weekly-change.ts';

test('each person has one change per week', () => {
	using db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	addUser(db, 'sam', 'x', 'UTC');
	const [robin, sam] = [1, 2];
	const monday = '2026-07-06';

	expect(getWeeklyChange(db, robin, monday)).toBe('');
	setWeeklyChange(db, robin, monday, 'Walk after lunch');
	setWeeklyChange(db, robin, monday, 'Walk before lunch');
	expect(getWeeklyChange(db, robin, monday)).toBe('Walk before lunch');
	expect(getWeeklyChange(db, robin, '2026-07-13')).toBe('');
	expect(getWeeklyChange(db, sam, monday)).toBe('');

	setWeeklyChange(db, sam, monday, '');
	expect(getWeeklyChange(db, robin, monday)).toBe('Walk before lunch');
	setWeeklyChange(db, robin, monday, '');
	expect(getWeeklyChange(db, robin, monday)).toBe('');
});
