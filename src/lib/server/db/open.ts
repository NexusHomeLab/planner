import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrations } from './migrations.ts';

/** Opens the database file, creating it if needed, and brings it up to the newest version. */
export function openDatabase(file: string, steps = migrations): DatabaseSync {
	mkdirSync(path.dirname(file), { recursive: true });
	const db = new DatabaseSync(file, { timeout: 5000 });
	try {
		migrate(db, steps);
		// Readers and the backup command don't block the app's writes.
		db.exec('PRAGMA journal_mode = WAL');
	} catch (error) {
		db.close();
		throw error;
	}
	return db;
}

function version(db: DatabaseSync): number {
	return db.prepare('PRAGMA user_version').get()!.user_version as number;
}

function migrate(db: DatabaseSync, steps: string[]): void {
	if (version(db) === steps.length) return;

	// All or nothing. The lock is taken first, so two processes can't both migrate.
	db.exec('BEGIN IMMEDIATE');
	try {
		const current = version(db);
		if (current > steps.length) {
			throw new Error(
				`The database is version ${current}, but this app only knows up to version ${steps.length}. ` +
					'Use a newer version of the app.'
			);
		}
		for (const sql of steps.slice(current)) db.exec(sql);
		db.exec(`PRAGMA user_version = ${steps.length}`);
		db.exec('COMMIT');
	} catch (error) {
		// Some errors, such as a full disk, already end the transaction.
		if (db.isTransaction) db.exec('ROLLBACK');
		throw error;
	}
}
