import type { DatabaseSync } from 'node:sqlite';

/**
 * The one thing the person wants to do differently in the week that starts on `monday`, or ''.
 * It stays from week to week until it's replaced or cleared.
 */
export function getWeeklyChange(db: DatabaseSync, userId: number, monday: string): string {
	const row = db
		.prepare(
			`SELECT text FROM weekly_change WHERE user_id = ? AND week_start <= ?
			ORDER BY week_start DESC LIMIT 1`
		)
		.get(userId, monday);
	return (row?.text as string | undefined) ?? '';
}

/** Applies from that week on. An empty text clears it, and earlier weeks keep what they had. */
export function setWeeklyChange(
	db: DatabaseSync,
	userId: number,
	monday: string,
	text: string
): void {
	db.prepare(
		`INSERT INTO weekly_change (user_id, week_start, text) VALUES (?, ?, ?)
		ON CONFLICT DO UPDATE SET text = excluded.text`
	).run(userId, monday, text);
}
