/** A goal that was reached. */
export interface Star {
	id: number;
	name: string;
	area: string;
	/** The day it was reached. */
	day: string;
}

export interface Area {
	name: string;
	/** Oldest first. */
	stars: Star[];
}

/** The reached goals by area, the area with the oldest star first. Those without one are together at the end. */
export function byArea(stars: Star[]): Area[] {
	const areas = new Map<string, Area>();
	for (const star of stars.toSorted((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0))) {
		const name = star.area || 'Other';
		// The same word with and without a capital is one area.
		const key = name.toLowerCase();
		const area = areas.get(key) ?? { name, stars: [] };
		area.stars.push(star);
		areas.set(key, area);
	}
	const other = areas.get('other');
	areas.delete('other');
	return [...areas.values(), ...(other ? [other] : [])];
}
