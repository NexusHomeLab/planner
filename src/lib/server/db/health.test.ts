import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { checkDatabase } from './health.ts';
import { openDatabase } from './open.ts';

test('a database that is missing or damaged is noticed while the app has it open', () => {
	const folder = mkdtempSync(path.join(tmpdir(), 'planner-'));
	const file = path.join(folder, 'planner.db');
	const db = openDatabase(file);
	try {
		expect(() => checkDatabase(file)).not.toThrow();
		for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true });
		expect(() => checkDatabase(file)).toThrow();
		writeFileSync(file, 'not a database');
		expect(() => checkDatabase(file)).toThrow();
	} finally {
		db.close();
		rmSync(folder, { recursive: true });
	}
});
