/** What an access key can be allowed to use, one by one. */
export const parts = {
	habits: 'Habits and goals',
	budgets: 'Budgets',
	mood: 'Mood, feelings and tags',
	notes: 'Written notes'
} as const;
export type Part = keyof typeof parts;

/** From the least to the most. Each one includes the ones before it. */
export const levels = {
	none: 'No access',
	read: 'Read',
	log: 'Read and log',
	change: 'Read, log and change'
} as const;
export type Level = keyof typeof levels;

/** Moods and notes can be logged, but there's nothing to change about them. */
export type Access = Record<'habits' | 'budgets', Level> &
	Record<'mood' | 'notes', Exclude<Level, 'change'>>;

const order = Object.keys(levels);
/** Whether `level` is at least `needed`. */
export const allows = (level: Level, needed: Level) =>
	order.indexOf(level) >= order.indexOf(needed);

/** What a key can be given for each part. */
export const choices = {
	habits: ['none', 'read', 'log', 'change'],
	budgets: ['none', 'read', 'log', 'change'],
	mood: ['none', 'read', 'log'],
	notes: ['none', 'read', 'log']
} as const satisfies { [P in Part]: readonly Access[P][] };
