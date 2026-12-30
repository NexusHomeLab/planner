/** Something to do in open time, as the person's assistant sent it. Pillar never writes one itself. */
export interface Suggestion {
	id: number;
	name: string;
	reason: string;
	/** The open time, in milliseconds since 1970, or null if any time will do. */
	slot: { start: number; end: number } | null;
	/** The to-do it's about: one from the backlog, or the one that was made when it was added. */
	todoId: number | null;
	/** What the person said, or null if they didn't. */
	answer: 'added' | 'declined' | null;
}
