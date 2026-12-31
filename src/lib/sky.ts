import type { Area, Star } from './stars.ts';

/** The sky with the reached goals: which stars are joined, and where they are. Worked out from the agreed mockup. */

/** `most` is how many constellations fit next to each other. */
export const skySize = (wide: boolean) =>
	wide ? { width: 944, height: 164, most: 6 } : { width: 360, height: 118, most: 4 };

/** Right ascension in hours and declination in degrees of each star, in the order they're joined. */
const shapes = [
	{ name: 'Cassiopeia', stars: '0.15 59.2, 0.68 56.5, 0.95 60.7, 1.43 60.2, 1.91 63.7' },
	{
		name: 'The Big Dipper',
		stars: '13.79 49.3, 13.4 54.9, 12.9 56, 12.26 57, 11.9 53.7, 11.03 56.4, 11.06 61.8'
	},
	{ name: 'Corvus', stars: '12.26 -17.5, 12.5 -16.5, 12.57 -23.4, 12.17 -22.6' },
	{
		name: 'Corona Borealis',
		stars: '15.46 29.1, 15.58 26.7, 15.71 26.3, 15.83 26.1, 15.96 26.9, 16.02 29.9'
	},
	{
		name: 'Scorpius',
		stars:
			'16.09 -19.8, 16 -22.6, 16.49 -26.4, 16.6 -28.2, 16.84 -34.3, 16.86 -38, 16.9 -42.4, 17.2 -43.2, 17.62 -43, 17.56 -37.1'
	}
].map(({ stars }) => flat(stars.split(', ').map((star) => star.split(' ').map(Number) as Point)));

type Point = [number, number];

/** As seen in the sky: east is on the left, and hours are narrower far from the equator. */
function flat(stars: Point[]): Point[] {
	const middle = stars.reduce((sum, [, declination]) => sum + declination, 0) / stars.length;
	const narrower = Math.cos((middle * Math.PI) / 180);
	return stars.map(([hours, declination]) => [-hours * 15 * narrower, -declination]);
}

/** The points in the middle of a box around 0 of that size, no matter how many of them there are. */
function fit(points: Point[], width: number, height: number): Point[] {
	const [left, right, top, bottom] = [0, 1].flatMap((axis) => {
		const values = points.map((point) => point[axis]);
		return [Math.min(...values), Math.max(...values)];
	});
	const scale = Math.min(width / (right - left || 1), height / (bottom - top || 1));
	return points.map(([x, y]) => [
		(x - (left + right) / 2) * scale,
		(y - (top + bottom) / 2) * scale
	]);
}

export interface Constellation {
	area: string;
	stars: (Star & { x: number; y: number })[];
}

/**
 * The constellations that fit, from left to right. An area starts another one when the first is full, and only the stars that
 * are reached are there. With more than fit, the areas with the latest star are shown, and then their earlier constellations.
 */
export function drawSky(areas: Area[], wide: boolean): Constellation[] {
	const { width, height, most } = skySize(wide);
	const all = areas.flatMap(({ name, stars }, index) => {
		const parts = [];
		for (let i = index, start = 0; start < stars.length; i++) {
			const shape = shapes[i % shapes.length];
			parts.push({ area: name, shape, stars: stars.slice(start, start + shape.length) });
			start += shape.length;
		}
		return parts.map((part, i) => ({ ...part, isLatest: i === parts.length - 1 }));
	});
	const latest = all
		.toSorted(
			(a, b) =>
				Number(b.isLatest) - Number(a.isLatest) ||
				(a.stars.at(-1)!.day < b.stars.at(-1)!.day ? 1 : -1)
		)
		.slice(0, most);
	const shown = all.filter((part) => latest.includes(part));
	const slot = width / shown.length;
	const box: Point = [Math.min(slot * 0.5, wide ? 150 : 70), height * (wide ? 0.5 : 0.44)];
	return shown.map(({ area, shape, stars }, i) => {
		const places = fit(shape.slice(0, stars.length), ...box);
		return {
			area,
			stars: stars.map((star, j) => ({
				...star,
				x: round(slot * (i + 0.5) + places[j][0]),
				y: round(height * 0.4 + places[j][1])
			}))
		};
	});
}

/** Where the date of a star is: from the star, and which side of the text that is. */
interface DatePlace {
	x: number;
	y: number;
	anchor: 'start' | 'middle' | 'end';
}

/**
 * A place for each date that isn't on top of a star or another date: on the outside, on the inside, above or below. Null if
 * there's none.
 */
export function placeDates(
	points: { x: number; y: number }[],
	middle: number
): (DatePlace | null)[] {
	const [width, height, gap] = [58, 14, 15];
	/** What's taken: left, top, right and bottom. */
	const taken = points.map(({ x, y }) => [x - 8, y - 8, x + 8, y + 8]);
	return points.map(({ x, y }) => {
		const sides: DatePlace[] = [
			{ x: gap, y: 4.5, anchor: 'start' },
			{ x: -gap, y: 4.5, anchor: 'end' }
		];
		if (x < middle - 1) sides.reverse();
		const places: DatePlace[] = [
			...sides,
			{ x: 0, y: -14, anchor: 'middle' },
			{ x: 0, y: 23, anchor: 'middle' }
		];
		for (const place of places) {
			const shift = { start: 0, middle: width / 2, end: width }[place.anchor];
			const [left, bottom] = [x + place.x - shift, y + place.y + 3];
			const box = [left, bottom - height, left + width, bottom];
			if (taken.some((other) => overlap(box, other))) continue;
			taken.push(box);
			return place;
		}
		return null;
	});
}

const overlap = (a: number[], b: number[]) =>
	a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const round = (value: number) => Math.round(value * 10) / 10;

/** Faint stars that mean nothing, always in the same places. */
export function backgroundStars(wide: boolean) {
	const { width, height } = skySize(wide);
	let seed = 11;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	return Array.from({ length: wide ? 90 : 45 }, () => ({
		x: round(random() * width),
		y: round(random() * height * 1.1),
		size: round(0.4 + random() * (wide ? 0.7 : 0.5)),
		light: round(0.12 + random() * 0.25)
	}));
}

/** A star with four long rays, around 0. */
export const starPath = (size: number) =>
	`M${Array.from({ length: 8 }, (_, i) => {
		const [angle, radius] = [(Math.PI * i) / 4, i % 2 ? size * 0.2 : size];
		return `${round(radius * Math.sin(angle))} ${round(-radius * Math.cos(angle))}`;
	}).join('L')}z`;
