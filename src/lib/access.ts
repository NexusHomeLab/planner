/** What an access key can be allowed to use, one by one. */
export const parts = {
	habits: 'Habits and goals',
	budgets: 'Budgets',
	mood: 'Mood, feelings and tags',
	notes: 'Written notes',
	todos: 'To-dos',
	suggestions: 'Suggestions'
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

/** A part that a key was never asked about can be missing. That's the same as no access, so check it with `allows`. */
export type Access = Record<Exclude<Part, 'todos' | 'suggestions'>, Level> &
	Partial<Record<Part, Level>>;

const order = Object.keys(levels);
/** Whether `level` is at least `needed`. */
export const allows = (level: Level | undefined, needed: Level) =>
	order.indexOf(level ?? 'none') >= order.indexOf(needed);

/** The highest level that does something, for the parts where that isn't the last one. */
const highest: Partial<Record<Part, Level>> = { todos: 'change', suggestions: 'log' };
/** The levels to choose from for a part. */
export const levelsFor = (part: Part) =>
	(Object.keys(levels) as Level[]).filter((level) => allows(highest[part] ?? 'delete', level));
