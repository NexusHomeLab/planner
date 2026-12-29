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
	change: 'Read, log and change',
	delete: 'Read, log, change and delete'
} as const;
export type Level = keyof typeof levels;

export type Access = Record<Part, Level>;

const order = Object.keys(levels);
/** Whether `level` is at least `needed`. */
export const allows = (level: Level, needed: Level) =>
	order.indexOf(level) >= order.indexOf(needed);

export const isLevel = (value: string): value is Level => Object.hasOwn(levels, value);
