import { expect, test } from 'vitest';
import { addDays } from './day.ts';
import { drawSky, placeDates, skySize } from './sky.ts';
import type { Area } from './stars.ts';

let id = 0;
/** An area with a star on each of these days of 2026. */
const area = (name: string, days: number[]): Area => ({
	name,
	stars: days.map((day) => ({
		...{ id: ++id, name: `${name} ${day}`, area: name, day: addDays('2026-01-01', day) }
	}))
});
const range = (length: number) => Array.from({ length }, (_, i) => i);

test('every star is in the picture, also a single one', () => {
	expect(drawSky([], true)).toEqual([]);
	const [one] = drawSky([area('Money', [1])], true);
	expect(one.stars).toMatchObject([{ x: 472, y: 65.6 }]);
	for (const wide of [true, false]) {
		const { width, height } = skySize(wide);
		const sky = drawSky(
			range(4).map((i) => area(`Area ${i}`, range(3))),
			wide
		);
		expect(sky.flatMap(({ stars }) => stars)).toHaveLength(12);
		for (const { x, y } of sky.flatMap(({ stars }) => stars)) {
			expect(x > 0 && x < width && y > 0 && y < height * 0.8).toBe(true);
		}
	}
});

test('an area starts another constellation when one is full', () => {
	const sky = drawSky([area('Money', range(12)), area('Health', [40])], true);
	expect(sky.map(({ area, stars }) => [area, stars.length])).toEqual([
		['Money', 5],
		['Money', 7],
		['Health', 1]
	]);
});

test('with more areas than fit, the ones with the latest star are shown', () => {
	const areas = [area('Money', range(12)), ...range(4).map((i) => area(`Area ${i}`, [20 + i]))];
	expect(drawSky(areas, false).map(({ area }) => area)).toEqual([
		...['Area 0', 'Area 1', 'Area 2', 'Area 3']
	]);
	expect(drawSky(areas, true).map(({ area }) => area)).toEqual([
		...['Money', 'Money', 'Area 0', 'Area 1', 'Area 2', 'Area 3']
	]);
});

test('a date moves when its place is taken, and is left out when there is none', () => {
	const at = (points: [number, number][]) =>
		placeDates(
			points.map(([x, y]) => ({ x, y })),
			100
		).map((place) => place && [place.x, place.y]);
	expect(
		at([
			[50, 50],
			[150, 50]
		])
	).toEqual([
		[-15, 4.5],
		[15, 4.5]
	]);
	// The second star is where the date of the first would be.
	expect(
		at([
			[50, 50],
			[20, 50]
		])
	).toEqual([
		[15, 4.5],
		[-15, 4.5]
	]);
	expect(
		at([
			[50, 50],
			[20, 50],
			[80, 50],
			[50, 35],
			[50, 68]
		])[0]
	).toBeNull();
});
