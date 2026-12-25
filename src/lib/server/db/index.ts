import type { DatabaseSync } from 'node:sqlite';
import { openDatabase } from './open.ts';

let opened: DatabaseSync | undefined;

/** The app's database. The file is `DATABASE_PATH`, or `data/planner.db` if that isn't set. */
export function db(): DatabaseSync {
	return (opened ??= openDatabase(process.env.DATABASE_PATH || 'data/planner.db'));
}
