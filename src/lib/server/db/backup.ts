import { existsSync, renameSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

/**
 * Copies the database in `file` to a new file, `copy`. It's safe while the app is writing: the copy
 * holds everything saved up to one moment. `copy` only appears once it's complete and checked.
 */
export function backup(file: string, copy: string): void {
	if (existsSync(copy)) throw new Error(`${copy} already exists.`);
	const unfinished = `${copy}.unfinished`;
	rmSync(unfinished, { force: true });
	try {
		using source = new DatabaseSync(file, { readOnly: true, timeout: 5000 });
		source.prepare('VACUUM INTO ?').run(unfinished);
		check(unfinished);
		renameSync(unfinished, copy);
	} finally {
		rmSync(unfinished, { force: true });
	}
}

function check(file: string): void {
	using db = new DatabaseSync(file, { readOnly: true });
	const result = db.prepare('PRAGMA integrity_check').get()?.integrity_check;
	if (result !== 'ok') throw new Error(`The copy is damaged: ${String(result)}`);
}
