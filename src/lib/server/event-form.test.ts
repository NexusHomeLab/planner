import { expect, test } from 'vitest';
import { parseEvent } from './event-form.ts';

const day = '2027-01-02';
const parse = (title: string, time: string) => {
	const form = new FormData();
	form.set('title', title);
	form.set('time', time);
	return parseEvent(form, day);
};

test('an event has a name and maybe a time', () => {
	expect(parse(' Family  lunch ', '13:00')).toEqual({ day, time: '13:00', title: 'Family lunch' });
	expect(parse('Holiday', '')).toEqual({ day, time: null, title: 'Holiday' });
});

test('mistakes are explained', () => {
	expect(() => parse(' ', '')).toThrow('Give the event a name.');
	expect(() => parse('a'.repeat(81), '')).toThrow('80');
	for (const time of ['24:00', '9:00', '12:60', '12:00:00', 'noon']) {
		expect(() => parse('Lunch', time)).toThrow('Enter a time');
	}
});
