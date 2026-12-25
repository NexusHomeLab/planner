/** The database file: `DATABASE_PATH`, or `data/planner.db` if that isn't set. */
export function databasePath(): string {
	return process.env.DATABASE_PATH || 'data/planner.db';
}
