import type { DatabaseSync } from 'node:sqlite';
import { isSameCode, newCode } from './code.ts';
import { hasUsers } from './db/user.ts';

/** Only in memory, so a restart makes a new one. */
let code: string | undefined;

/** While nobody has an account, writes a code to the logs that proves who can read them. */
export function offerSetup(db: DatabaseSync): void {
	if (hasUsers(db)) return;
	code = newCode();
	console.log(
		`Nobody has an account yet. Open Pillar and create the first one with this code: ${code}`
	);
}

export const isSetupCode = (typed: string): boolean =>
	code !== undefined && isSameCode(typed, code);
