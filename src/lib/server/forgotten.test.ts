import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openDatabase } from './db/open.ts';
import { sessionUser } from './db/session.ts';
import { addUser } from './db/user.ts';
import { choosePassword, isPasswordCode, offerNewPassword } from './forgotten.ts';
import { logIn } from './login.ts';
import { hashPassword } from './password.ts';

const [old, better] = ['an invented password', 'another invented one'];
/** Each test is on another day, so a code of one is over in the next. */
let day = Date.UTC(2026, 6, 1);
const at = (minutes: number) => new Date(day + minutes * 60_000);
const log = vi.fn<(text: string) => void>();

beforeEach(() => {
	day += 24 * 60 * 60_000;
	log.mockClear();
	vi.spyOn(console, 'log').mockImplementation(log);
});
afterEach(() => vi.restoreAllMocks());

const lastCode = () => /code: (\w{4}-\w{4}-\w{4})$/.exec(log.mock.lastCall![0])![1];

async function withPeople() {
	const db = openDatabase(':memory:');
	addUser(db, 'robin', await hashPassword(old), 'UTC');
	addUser(db, 'sam', await hashPassword(old), 'UTC');
	return db;
}

test('the logs get the usernames and a code, but no other one while it works', async () => {
	using db = await withPeople();
	expect(isPasswordCode('', at(0))).toBe(false);
	offerNewPassword(db, at(0));
	expect(log.mock.lastCall![0]).toContain('robin, sam');
	const code = lastCode();
	offerNewPassword(db, at(14));
	expect(log).toHaveBeenCalledTimes(1);
	expect(isPasswordCode(code.toLowerCase(), at(14))).toBe(true);
	expect(isPasswordCode('AAAA-AAAA-AAAA', at(14))).toBe(false);

	expect(isPasswordCode(code, at(15))).toBe(false);
	offerNewPassword(db, at(15));
	expect(lastCode()).not.toBe(code);
	expect(isPasswordCode(code, at(15))).toBe(false);
});

test('a new password logs in at once after many wrong ones, and ends the other sessions', async () => {
	using db = await withPeople();
	const before = (await logIn(db, 'robin', old, at(0))) as { token: string };
	const sams = (await logIn(db, 'sam', old, at(0))) as { token: string };
	for (let i = 0; i < 6; i++) await logIn(db, 'robin', 'a wrong password', at(1));
	expect(await logIn(db, 'robin', old, at(1))).toHaveProperty('waitSeconds');

	offerNewPassword(db, at(1));
	const code = lastCode();
	expect(await choosePassword(db, 'AAAA', 'robin', better, at(1))).toEqual({ wrong: 'code' });
	expect(await choosePassword(db, code, 'nobody', better, at(1))).toEqual({ wrong: 'username' });
	const result = (await choosePassword(db, code, 'Robin', better, at(1))) as { token: string };
	expect(sessionUser(db, result.token, at(1))?.username).toBe('robin');
	expect(sessionUser(db, before.token, at(1))).toBeUndefined();
	expect(sessionUser(db, sams.token, at(1))?.username).toBe('sam');
	expect(await logIn(db, 'robin', better, at(1))).toHaveProperty('token');
	expect(await logIn(db, 'robin', old, at(1))).toEqual({ wrong: true });

	// It's used up.
	expect(await choosePassword(db, code, 'sam', better, at(1))).toEqual({ wrong: 'code' });
});

test('a code that is sent twice at once only works once', async () => {
	using db = await withPeople();
	offerNewPassword(db, at(0));
	const results = await Promise.all(
		['robin', 'sam'].map((name) => choosePassword(db, lastCode(), name, better, at(0)))
	);
	expect(results.filter((result) => 'token' in result)).toHaveLength(1);
});
