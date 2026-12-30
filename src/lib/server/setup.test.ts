import { afterEach, expect, test, vi } from 'vitest';
import { openDatabase } from './db/open.ts';
import { addFirstUser, addUser, hasUsers } from './db/user.ts';
import { isSetupCode, offerSetup } from './setup.ts';

afterEach(() => vi.restoreAllMocks());

test('the code is in the logs, and only that one works', () => {
	const log = vi.spyOn(console, 'log').mockImplementation(() => {});
	using db = openDatabase(':memory:');
	expect(isSetupCode('')).toBe(false);
	offerSetup(db);
	const code = /code: (\w{4}-\w{4}-\w{4})$/.exec(log.mock.calls[0][0] as string)![1];
	expect(isSetupCode(code)).toBe(true);
	expect(isSetupCode(` ${code.toLowerCase().replaceAll('-', ' ')} `)).toBe(true);
	for (const wrong of ['', code.slice(1), `${code}A`, 'AAAA-AAAA-AAAA', 'ÄÄÄÄ']) {
		expect(isSetupCode(wrong)).toBe(false);
	}

	// A restart makes another one.
	offerSetup(db);
	expect(isSetupCode(code)).toBe(false);
});

test('there is no code once someone has an account', () => {
	const log = vi.spyOn(console, 'log').mockImplementation(() => {});
	using db = openDatabase(':memory:');
	addUser(db, 'robin', 'x', 'UTC');
	offerSetup(db);
	expect(log).not.toHaveBeenCalled();
});

test('only one account can be the first', () => {
	using db = openDatabase(':memory:');
	expect(hasUsers(db)).toBe(false);
	expect(addFirstUser(db, 'robin', 'x', 'UTC')).toBe(true);
	expect(hasUsers(db)).toBe(true);
	expect(addFirstUser(db, 'sam', 'x', 'UTC')).toBe(false);
	expect(db.prepare('SELECT username FROM user').all()).toEqual([{ username: 'robin' }]);
	expect(db.prepare('SELECT count(*) AS labels FROM label').get()).toEqual({ labels: 18 });
});
