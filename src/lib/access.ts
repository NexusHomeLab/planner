/** What an access key can be allowed to use, one by one. */
export const parts = {
	habits: 'Habits and goals',
	budgets: 'Budgets',
	mood: 'Mood, feelings and tags',
	notes: 'Written notes'
} as const;
export type Part = keyof typeof parts;

/** "Log" includes reading. */
export const levels = { none: 'No access', read: 'Read', log: 'Read and log' } as const;
export type Level = keyof typeof levels;

export type Access = Record<Part, Level>;

export const isLevel = (value: string): value is Level => Object.hasOwn(levels, value);
