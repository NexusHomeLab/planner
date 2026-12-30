import type { DatabaseSync } from 'node:sqlite';

/** What an access key can be used for. The tools for assistants have the same names. */
export type Action =
	| 'list_trackers'
	| 'read_day'
	| 'read_progress'
	| 'log_amount'
	| 'log_step'
	| 'log_mood'
	| 'create_tracker'
	| 'edit_tracker'
	| 'archive_tracker'
	| 'delete_tracker'
	| 'delete_mood'
	| 'edit_labels'
	| 'set_weekly_change'
	| 'list_todos'
	| 'create_todo'
	| 'edit_todo'
	| 'finish_todo'
	| 'read_suggestions'
	| 'suggest';

/** One value that was there before and after, as text. Null means there was none. */
export interface Change {
	field: string;
	before: string | null;
	after: string | null;
}

/** One thing that was done with an access key, or refused. */
export interface Activity {
	keyName: string;
	action: Action;
	outcome: 'read' | 'change' | 'refused';
	/** The tracker, step, to-do or period, as it was called then. */
	about?: string;
	day?: string;
	changes?: Change[];
	/** A note was sent. Its text isn't kept. */
	note?: true;
	/** Why it was refused, and what was sent. */
	reason?: string;
	sent?: string;
}

const daysKept = 90;

export function addActivity(
	db: DatabaseSync,
	userId: number,
	{ keyName, action, outcome, ...details }: Activity,
	now: Date
): void {
	db.prepare(
		`INSERT INTO activity (user_id, time, key_name, action, outcome, details)
		VALUES (?, ?, ?, ?, ?, ?)`
	).run(userId, now.getTime(), keyName, action, outcome, JSON.stringify(details));
}

/** Newest first: only the ones `before` an id, and without reading unless `reads` is true. */
export function listActivity(
	db: DatabaseSync,
	userId: number,
	{ reads = true, before = Number.MAX_SAFE_INTEGER, limit = -1 } = {}
): (Activity & { id: number; time: number })[] {
	const rows = db
		.prepare(
			`SELECT id, time, key_name AS keyName, action, outcome, details
			FROM activity WHERE user_id = ? AND id < ? AND (? OR outcome <> 'read')
			ORDER BY id DESC LIMIT ?`
		)
		.all(userId, before, Number(reads), limit) as unknown as (Activity & {
		id: number;
		time: number;
		details: string;
	})[];
	return rows.map(({ details, ...row }) => ({
		...row,
		...(JSON.parse(details) as Partial<Activity>)
	}));
}

/** Everyone's entries that are too old to keep. */
export function removeOldActivity(db: DatabaseSync, now: Date): void {
	const oldest = now.getTime() - daysKept * 24 * 60 * 60 * 1000;
	db.prepare('DELETE FROM activity WHERE time < ?').run(oldest);
}
