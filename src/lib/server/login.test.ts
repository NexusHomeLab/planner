import { argon2 } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { endSession, sessionDays, sessionUser } from './db/session.ts';
import { openDatabase } from './db/open.ts';
import { addUser, setPassword } from './db/user.ts';
import { logIn } from './login.ts';
import { hashPassword } from './password.ts';

// The real thing, but it can be asked how it was called.
vi.mock('node:crypto', async (original) => {
	const crypto = await original<typeof import('node:crypto')>();
	return { ...crypto, argon2: vi.fn(crypto.argon2) };
});

let hash: string;
let db: DatabaseSync;
let name: string;
let number = 0;

const start = new Date('2026-07-06T12:00:00Z');
const after = (seconds: number) => new Date(start.getTime() + seconds * 1000);

beforeAll(async () => {
	hash = await hashPassword('right password');
});
beforeEach(() => {
	db = openDatabase(':memory:');
	name = `robin${++number}`; // Tries are remembered per name, so each test has its own.
	addUser(db, name, hash, 'Europe/Paris');
	return () => db.close();
});

async function logInAs(username: string): Promise<string> {
	const result = await logIn(db, username, 'right password', start);
	if (!('token' in result)) throw new Error(JSON.stringify(result));
	return result.token;
}

test('the right password starts a session, whose token is not stored', async () => {
	const token = await logInAs(name.toUpperCase());
	expect(sessionUser(db, token, start)).toEqual({
		id: 1,
		username: name,
		timeZone: 'Europe/Paris'
	});
	expect(JSON.stringify(db.prepare('SELECT * FROM session').all())).not.toContain(token);
	expect(sessionUser(db, 'made up', start)).toBeUndefined();
});

test('a session ends by logging out, and only that one', async () => {
	const phone = await logInAs(name);
	const laptop = await logInAs(name);
	endSession(db, phone);
	expect(sessionUser(db, phone, start)).toBeUndefined();
	expect(sessionUser(db, laptop, start)?.username).toBe(name);
});

test('a session ends by itself, and is cleared away at the next login', async () => {
	const token = await logInAs(name);
	const end = sessionDays * 24 * 60 * 60;
	expect(sessionUser(db, token, after(end - 1))).toBeDefined();
	expect(sessionUser(db, token, after(end))).toBeUndefined();
	await logIn(db, name, 'right password', after(end));
	expect(db.prepare('SELECT count(*) AS n FROM session').get()).toEqual({ n: 1 });
});

test('an old password doesn’t log in when it’s replaced during the check', async () => {
	const newHash = await hashPassword('another password');
	const login = logIn(db, name, 'right password', start);
	setPassword(db, 1, newHash);
	expect(await login).toEqual({ wrong: true });
	expect(db.prepare('SELECT count(*) AS n FROM session').get()).toEqual({ n: 0 });
	expect(await logIn(db, name, 'another password', start)).toHaveProperty('token');
});

test.each(['a known', 'an unknown'])('wrong passwords for %s username slow down', async (kind) => {
	const username = kind === 'a known' ? name : `nobody${number}`;
	const wrong = (seconds: number) => logIn(db, username, 'wrong password', after(seconds));

	for (let i = 0; i < 5; i++) expect(await wrong(0)).toEqual({ wrong: true });
	expect(await wrong(0)).toEqual({ waitSeconds: 1 });
	expect(await wrong(1)).toEqual({ wrong: true });
	expect(await wrong(1)).toEqual({ waitSeconds: 2 });
	for (const seconds of [3, 7, 15, 31, 63]) expect(await wrong(seconds)).toEqual({ wrong: true });
	expect(await wrong(63)).toEqual({ waitSeconds: 60 });
	// Even the right password has to wait, and upper case doesn't get around it.
	expect(await logIn(db, username.toUpperCase(), 'right password', after(64))).toEqual({
		waitSeconds: 59
	});
});

test('one person’s wrong passwords don’t slow down another', async () => {
	addUser(db, `sam${number}`, hash, 'UTC');
	for (let i = 0; i < 6; i++) await logIn(db, name, 'wrong password', start);
	expect(await logInAs(`sam${number}`)).toBeTruthy();
});

test('tries sent all at once are slowed down too', async () => {
	const results = await Promise.all(
		Array.from({ length: 20 }, () => logIn(db, name, 'wrong password', start))
	);
	expect(results.filter((result) => 'wrong' in result)).toHaveLength(5);
});

test('a right password clears the count', async () => {
	for (let i = 0; i < 4; i++) await logIn(db, name, 'wrong password', start);
	await logInAs(name);
	for (let i = 0; i < 5; i++) {
		expect(await logIn(db, name, 'wrong password', start)).toEqual({ wrong: true });
	}
});

test('an unknown username costs exactly the same hashing as a wrong password', async () => {
	/** What argon2 was asked to do, without the random salt and the password itself. */
	const work = async (username: string) => {
		vi.mocked(argon2).mockClear();
		await logIn(db, username, 'wrong password', start);
		return vi.mocked(argon2).mock.calls.map(([algorithm, options]) => {
			const { memory, passes, parallelism, tagLength, nonce } = options;
			return {
				algorithm,
				memory,
				passes,
				parallelism,
				tagLength,
				salt: (nonce as Buffer).byteLength
			};
		});
	};
	const known = await work(name);
	expect(known).toHaveLength(1);
	expect(await work(`nobody${number}`)).toEqual(known);
});
