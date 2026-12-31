import { randomInt, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hasUsers } from './db/user.ts';

/** Without letters and digits that look like another one. */
const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Only in memory, so a restart makes a new one. */
let code: string | undefined;

/** While nobody has an account, writes a code to the logs that proves who can read them. It's 60 bits, too many to guess. */
export function offerSetup(db: DatabaseSync): void {
	if (hasUsers(db)) return;
	const letters = Array.from({ length: 12 }, () => characters[randomInt(characters.length)]);
	code = letters.join('');
	console.log(
		`Nobody has an account yet. Open Pillar and create the first one with this code: ${code.replace(/(.{4})(?=.)/g, '$1-')}`
	);
}

/** Spaces, dashes and lower case don't matter. */
export function isSetupCode(typed: string): boolean {
	const given = Buffer.from(typed.toUpperCase().replaceAll(/[^A-Z0-9]/g, ''));
	return code?.length === given.length && timingSafeEqual(Buffer.from(code), given);
}
