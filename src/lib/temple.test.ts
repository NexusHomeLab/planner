import { expect, test } from 'vitest';
import { drawTemple, stonesLaid } from './temple.ts';

test.each([
	[0, 0],
	[0.001, 1],
	[0.19, 1],
	[0.3, 3],
	[0.57, 5],
	[0.999, 9],
	[1, 10],
	[2.5, 10]
])('a share of %d lays %d of 10 stones', (share, stones) => {
	expect(stonesLaid(share, 10)).toBe(stones);
});

test('dividing decimals doesn’t cost a stone', () => {
	expect(stonesLaid(0.7 / 1, 10)).toBe(7);
	expect(stonesLaid(2.1 / 7, 10)).toBe(3);
});

test.each([true, false])('all pillars are in one row, inside the drawing (wide: %s)', (wide) => {
	for (let count = 0; count <= 6; count++) {
		const { width, half, pillars, side, slot, walls } = drawTemple(count, 10, wide);
		expect(pillars).toHaveLength(count);
		for (const [i, x] of pillars.entries()) {
			expect(x - half).toBeGreaterThan(0);
			expect(x + half).toBeLessThan(width);
			if (i) expect(x - pillars[i - 1]).toBeGreaterThan(half * 2);
		}
		expect(side * 2 + slot * count).toBeCloseTo(width, 0);
		expect(walls !== '').toBe(count < 3);
	}
});
