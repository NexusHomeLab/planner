/** What an entry in the log can be. */
export const logKinds = { note: 'Note', event: 'Event', todo: 'To-do' } as const;
export type LogKind = keyof typeof logKinds;

export interface LogEntry {
	id: number;
	day: string;
	kind: LogKind;
	/** For a to-do, its name. */
	text: string;
	/** When it was written, in milliseconds since 1970. */
	time: number;
	/** The to-do itself. It's the same one as in the list. */
	todo: { id: number; inBacklog: boolean; finishedDay: string | null } | null;
}
