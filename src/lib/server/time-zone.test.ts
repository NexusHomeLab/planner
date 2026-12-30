import { expect, test } from 'vitest';
import { timeZones } from './time-zone.ts';

test('the list has real time zones, and the current one once', () => {
	const zones = timeZones('Europe/Paris');
	expect(zones).toEqual([...zones].sort());
	expect(zones.filter((zone) => zone === 'Europe/Paris')).toHaveLength(1);
	expect(zones).toContain('UTC');
	for (const wrong of ['', 'Paris', '+01:00', 'Europe/Nowhere']) expect(zones).not.toContain(wrong);
	for (const timeZone of zones) {
		expect(() => new Intl.DateTimeFormat('en', { timeZone }), timeZone).not.toThrow();
	}
	// Another name for one that's on the list.
	const other = zones.includes('Europe/Kyiv') ? 'Europe/Kiev' : 'Europe/Kyiv';
	expect(zones).not.toContain(other);
	expect(timeZones(other)).toContain(other);
});
