import type { DatabaseSync } from 'node:sqlite';
import { startSession } from './db/session.ts';
import { transaction } from './db/transaction.ts';
import { findLogin } from './db/user.ts';
import { passwordMatches } from './password.ts';

const freeTries = 5;
const longestWait = 60_000;
const forgetAfter = 60 * 60_000;

/** Tries per username since the last success. Kept in memory: a restart clears them. */
const tries = new Map<string, { count: number; last: number }>();

/** After five wrong passwords the wait is 1 second, and doubles each time up to a minute. */
function waitFor(username: string, now: number): number {
	const tried = tries.get(username);
	if (!tried || tried.count < freeTries) return 0;
	const wait = Math.min(1000 * 2 ** (tried.count - freeTries), longestWait);
	return Math.max(0, tried.last + wait - now);
}

export type LoginResult = { token: string } | { waitSeconds: number } | { wrong: true };

/**
 * Checks a username and password and starts a session. An unknown username is treated exactly like
 * a wrong password, including the waits, so nobody can find out who has an account.
 */
export async function logIn(
	db: DatabaseSync,
	username: string,
	password: string,
	now = new Date()
): Promise<LoginResult> {
	const name = username.toLowerCase();
	const time = now.getTime();
	for (const [key, tried] of tries) if (time - tried.last > forgetAfter) tries.delete(key);

	const wait = waitFor(name, time);
	if (wait > 0) return { waitSeconds: Math.ceil(wait / 1000) };

	// Counted before the slow check, so many tries sent at once can't all get in.
	tries.set(name, { count: (tries.get(name)?.count ?? 0) + 1, last: time });

	const found = findLogin(db, username);
	if (!(await passwordMatches(password, found?.passwordHash)) || !found) return { wrong: true };
	// The password can have been replaced during the slow check, so it's read again.
	return transaction(db, () => {
		if (findLogin(db, username)?.passwordHash !== found.passwordHash) return { wrong: true };
		const token = startSession(db, found.id, now);
		tries.delete(name);
		return { token };
	});
}
