import { expect, test } from 'vitest';
import { byArea } from './stars.ts';

test('reached goals are together by area, in the order of their dates', () => {
	const star = (name: string, area: string, day: string) => ({ id: 0, name, area, day });
	const areas = byArea([
		star('Clear the attic', '', '2026-01-01'),
		star('Three months of rent', 'Money', '2026-10-09'),
		star('Run 5 km', 'Health', '2026-05-02'),
		star('Pay off the card', 'money', '2026-03-14')
	]);
	expect(areas.map(({ name, stars }) => [name, stars.map((star) => star.name)])).toEqual([
		['money', ['Pay off the card', 'Three months of rent']],
		['Health', ['Run 5 km']],
		['Other', ['Clear the attic']]
	]);
	expect(byArea([])).toEqual([]);

	// Someone's own area with that name is the same one, so no name is there twice.
	const others = byArea([star('Attic', '', '2026-01-01'), star('Fence', 'other', '2026-02-01')]);
	expect(others.map(({ name, stars }) => [name, stars.length])).toEqual([['Other', 2]]);
});
