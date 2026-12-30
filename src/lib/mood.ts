/** What each mood is called, from 1 to 10. A mood's value is its place in this list, counted from 1. */
export const moods = Array.from({ length: 10 }, (_, i) => `Mood ${i + 1} of 10`);

export interface Mood {
	/** From 1, worst, to 10, best. */
	value: number;
	feelings: string[];
	/** What shaped the day. */
	tags: string[];
	/** One line about the day, or ''. */
	note: string;
}

/** What a day can have next to its value. Each person has their own list of both. */
export type LabelKind = 'feeling' | 'tag';

export interface Label {
	id: number;
	name: string;
}

/** Something to choose for a day. One that's no longer on the person's list is still there on the days that have it. */
export interface LabelChoice extends Label {
	listed: boolean;
}
