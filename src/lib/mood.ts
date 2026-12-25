/** A mood's value is its place in this list, counted from 1. */
export const moods = ['Rough', 'Low', 'Okay', 'Good', 'Great'] as const;

export interface Mood {
	/** From 1, rough, to 5, great. */
	value: number;
	tags: string[];
	/** One line about the day, or ''. */
	note: string;
}
