import type { DatabaseSync } from 'node:sqlite';

export interface Event {
	id: number;
	day: string;
	/** HH:MM, or null when it's for the whole day. */
	time: string | null;
	title: string;
}

/** The person's events from `first` to `last`. On each day, the ones for the whole day come first. */
export function listEvents(db: DatabaseSync, userId: number, first: string, last: string): Event[] {
	return db
		.prepare(
			`SELECT id, day, time, title FROM event WHERE user_id = ? AND day BETWEEN ? AND ?
			ORDER BY day, time, id`
		)
		.all(userId, first, last) as unknown as Event[];
}

export function addEvent(db: DatabaseSync, userId: number, event: Omit<Event, 'id'>): void {
	db.prepare('INSERT INTO event (user_id, day, time, title) VALUES (?, ?, ?, ?)').run(
		userId,
		event.day,
		event.time,
		event.title
	);
}

/** Returns whether the person had such an event. */
export function removeEvent(db: DatabaseSync, userId: number, eventId: number): boolean {
	const { changes } = db
		.prepare('DELETE FROM event WHERE id = ? AND user_id = ?')
		.run(eventId, userId);
	return changes === 1;
}
