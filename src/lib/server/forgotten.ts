import type { DatabaseSync } from 'node:sqlite';
import { isSameCode, newCode } from './code.ts';
import { startSession } from './db/session.ts';
import { findLogin, listUsernames, setPassword } from './db/user.ts';
import { forgetTries } from './login.ts';
import { hashPassword } from './password.ts';

const minutes = 15;

/** Only in memory, so a restart ends it. */
let offered: { code: string; until: number } | undefined;

/** Writes a code to the logs, unless the last one still works. So nobody can fill the logs, or end someone's code. */
export function offerNewPassword(db: DatabaseSync, now: Date): void {
	if (offered && now.getTime() < offered.until) return;
	offered = { code: newCode(), until: now.getTime() + minutes * 60_000 };
	console.log(
		`Someone forgot their password. These people have an account: ${listUsernames(db).join(', ')}. For ${minutes} minutes, one of them can choose a new password with this code: ${offered.code}`
	);
}

export const isPasswordCode = (typed: string, now: Date): boolean =>
	offered !== undefined && now.getTime() < offered.until && isSameCode(typed, offered.code);

/** Uses the code up, logs the person out everywhere and starts a new session. */
export async function choosePassword(
	db: DatabaseSync,
	code: string,
	username: string,
	password: string,
	now: Date
): Promise<{ token: string } | { wrong: 'code' | 'username' }> {
	if (!isPasswordCode(code, now)) return { wrong: 'code' };
	const found = findLogin(db, username);
	if (!found) return { wrong: 'username' };
	const passwordHash = await hashPassword(password);
	// Someone can have used the code while that was going on.
	if (!isPasswordCode(code, now)) return { wrong: 'code' };
	setPassword(db, found.id, passwordHash);
	offered = undefined;
	// After many wrong passwords they'd have to wait, also with the right one.
	forgetTries(username);
	return { token: startSession(db, found.id, now) };
}
