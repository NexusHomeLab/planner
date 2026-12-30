import { expect, test } from 'vitest';
import { drawArch, drawRoad, pictureSize } from './goal-picture.ts';

/** Every number in a path, except the flags and radii of arcs. */
const numbers = (d: string) =>
	d
		.replaceAll(/A\S+ \S+ 0 0 \d/g, ' ')
		.match(/-?\d+(\.\d+)?/g)!
		.map(Number);

test('an arch has a stone for each step up to 12, and the keystone comes last', () => {
	for (const wide of [true, false]) {
		const { width, height } = pictureSize(wide);
		for (let steps = 1; steps <= 14; steps++) {
			const { stones } = drawArch(steps, wide);
			expect(stones).toHaveLength(Math.min(steps, 12));
			expect(stones.map(({ isKeystone }) => isKeystone).indexOf(true)).toBe(stones.length - 1);
			expect(new Set(stones.map(({ d }) => d)).size).toBe(stones.length);
			for (const { d } of stones) {
				for (const value of numbers(d)) {
					expect(value).toBeGreaterThan(-height);
					expect(value).toBeLessThan(width / 2);
				}
			}
		}
	}
});

test('a side without a step is there from the start', () => {
	expect([1, 2, 3].map((steps) => drawArch(steps, true).sides.length)).toEqual([2, 1, 0]);
});

test('the road is paved as far as the amount goes', () => {
	const half = drawRoad(0.5, 0.25, 9, true);
	expect(half.paved).toBeCloseTo(half.length / 2, 1);
	expect(half.marks).toHaveLength(8);
	expect(half.marks.filter(({ passed }) => passed)).toHaveLength(4);
	expect(drawRoad(0, 0, 4, true)).toMatchObject({ paved: 0, joints: '' });
	expect(drawRoad(-0.2, 0, 4, true).paved).toBe(0);
	const over = drawRoad(1.4, 1, 4, false);
	expect(over.paved).toBe(over.length);
	expect(over.marks.every(({ passed }) => passed)).toBe(true);
});

test('the flag is where a steady pace would be, from the start to the temple', () => {
	expect(drawRoad(0.5, null, 4, true).flag).toBeNull();
	expect(drawRoad(0.5, 0, 4, true).flag).toMatchObject({ x: -105.8, y: -6.09 });
	const { flag, temple } = drawRoad(0.5, 1, 4, true);
	expect(flag!.x).toBeCloseTo(temple.x, 1);
});
