import type { DatabaseSync } from 'node:sqlite';

/** The one thing the person wants to do differently in the week that starts on `monday`, or ''. */
export function getWeeklyChange(db: DatabaseSync, userId: number, monday: string): string {
	const row = db
		.prepare('SELECT text FROM weekly_change WHERE user_id = ? AND week_start = ?')
		.get(userId, monday);
	return (row?.text as string | undefined) ?? '';
}

/** An empty text removes it. */
export function setWeeklyChange(
	db: DatabaseSync,
	userId: number,
	monday: string,
	text: string
): void {
	if (text === '') {
		db.prepare('DELETE FROM weekly_change WHERE user_id = ? AND week_start = ?').run(
			userId,
			monday
		);
	} else {
		db.prepare(
			`INSERT INTO weekly_change (user_id, week_start, text) VALUES (?, ?, ?)
			ON CONFLICT DO UPDATE SET text = excluded.text`
		).run(userId, monday, text);
	}
}
