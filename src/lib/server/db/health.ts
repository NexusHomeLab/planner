import { DatabaseSync } from 'node:sqlite';

/**
 * Throws if the database can't be read. It opens the file again, because the app's own connection
 * keeps working for a while after the file is gone.
 */
export function checkDatabase(file: string): void {
	using db = new DatabaseSync(file, { readOnly: true, timeout: 1000 });
	db.prepare('SELECT count(*) FROM user').get();
}
