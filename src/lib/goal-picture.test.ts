import { expect, test } from 'vitest';
import { drawArch, drawRoad, drawRuin, pictureSize } from './goal-picture.ts';

/** Every number in a path, except the flags and radii of arcs. */
const numbers = (d: string) =>
	d
		.replaceAll(/A\S+ \S+ 0 0 \d/g, ' ')
		.match(/-?\d+(\.\d+)?/g)!
		.map(Number);

const road = (share: number, pace: number | null, parts: number, wide: boolean, highest = share) =>
	drawRoad({ share, highest, pace }, parts, wide);

test('an arch has a stone for each step up to 12, and the keystone comes last', () => {
	for (const wide of [true, false]) {
		const { width, height } = pictureSize(wide);
		for (let steps = 1; steps <= 14; steps++) {
			const { stones } = drawArch(steps, wide);
			expect(stones).toHaveLength(Math.min(steps, 12));
			expect(stones.map(({ isKeystone }) => isKeystone).indexOf(true)).toBe(stones.length - 1);
			expect(new Set(stones.map(({ d }) => d)).size).toBe(stones.length);
			for (const { d, crack } of stones) {
				expect(crack).toMatch(/^M/);
				for (const value of [...numbers(d), ...numbers(crack)]) {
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
	const half = road(0.5, 0.25, 9, true);
	expect(half.paved).toBeCloseTo(half.length / 2, 1);
	expect(half.marks).toHaveLength(8);
	expect(half.marks.filter(({ passed }) => passed)).toHaveLength(4);
	expect(road(0, 0, 4, true)).toMatchObject({ paved: 0, joints: '' });
	expect(road(-0.2, 0, 4, true).paved).toBe(0);
	const over = road(1.4, 1, 4, false);
	expect(over.paved).toBe(over.length);
	expect(over.marks.every(({ passed }) => passed)).toBe(true);
});

test('the flag is where a steady pace would be, from the start to the temple', () => {
	expect(road(0.5, null, 4, true).flag).toBeNull();
	expect(road(0.5, 0, 4, true).flag).toMatchObject({ x: -105.8, y: -6.09 });
	const { flag, temple } = road(0.5, 1, 4, true);
	expect(flag!.x).toBeCloseTo(temple.x, 1);
});

test('a road is broken from the total up to the highest one', () => {
	expect(road(0.5, 0, 4, true).broken).toBeNull();
	const { broken, paved, length } = road(0.5, 0, 4, true, 0.6);
	const [start, end] = [paved, length * 0.6];
	const dashes = broken!.split(' ').map(Number);
	expect(dashes.slice(0, 2)).toEqual([0, start]);
	const pieces = dashes.slice(2, -2).reduce((sum, part) => sum + part, 0);
	expect(Math.abs(pieces - (end - start))).toBeLessThan(11);

	// Never further than the highest total, also when that's less than a piece away.
	const near = road(0.5, 0, 4, true, 0.501);
	const [, , piece] = near.broken!.split(' ').map(Number);
	expect(piece).toBeCloseTo(near.length * 0.001, 1);
	expect(road(0.5, 0, 4, true, 0.5 + 1e-12).broken).toBeNull();
});

test('a ruin has up to 7 of the finished stones on the ground', () => {
	expect([0, 3, 12].map((steps) => drawRuin(steps, true).stones.length)).toEqual([0, 3, 7]);
});
