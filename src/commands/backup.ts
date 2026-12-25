// node src/commands/backup.ts <new file>
import { backup } from '#lib/server/db/backup.ts';
import { databasePath } from '#lib/server/db/path.ts';

const copy = process.argv[2];
try {
	if (!copy) throw new Error('Usage: node src/commands/backup.ts <new file>');
	backup(databasePath(), copy);
	console.log(`Saved a copy to ${copy}`);
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
