import type { DatabaseSync } from 'node:sqlite';

/** Saves everything `work` does, or nothing if it throws. */
export function transaction<T>(db: DatabaseSync, work: () => T): T {
	// Takes the write lock first, so nothing changes between reading and writing.
	db.exec('BEGIN IMMEDIATE');
	try {
		const result = work();
		db.exec('COMMIT');
		return result;
	} catch (error) {
		// Some errors, such as a full disk, already end the transaction.
		if (db.isTransaction) db.exec('ROLLBACK');
		throw error;
	}
}
