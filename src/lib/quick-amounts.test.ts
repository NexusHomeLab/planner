import { expect, test } from 'vitest';
import { quickAmounts } from './quick-amounts.ts';

// The first five are the buttons in docs/design/mockup.html.
test.each([
	[240, [10, 20]],
	[420, [20, 40]],
	[2100, [100, 200]],
	[2000, [100, 200]],
	[5, [1]],
	[9, [1]],
	[10, [1, 2]],
	[0.5, []],
	[1e9, [5e7, 1e8]]
])('a target of %d gets %j', (target, amounts) => {
	expect(quickAmounts(target)).toEqual(amounts);
});
