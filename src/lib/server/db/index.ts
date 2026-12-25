import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from './open.ts';
import { databasePath } from './path.ts';

let opened: DatabaseSync | undefined;

/** The app's database, opened on first use. */
export function db(): DatabaseSync {
	return (opened ??= openDatabase(databasePath()));
}
