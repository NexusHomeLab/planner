import { expect, test } from 'vitest';
import { parseMood, parseTags } from './mood-form.ts';

function form(...fields: [string, string][]): FormData {
	const data = new FormData();
	for (const [name, value] of fields) data.append(name, value);
	return data;
}

test('a mood has a value, known tags and one line', () => {
	const sent = form(
		['mood', '4'],
		['tag', 'Work'],
		['tag', 'Invented'],
		['note', ' Two\r\nlines ']
	);
	expect(parseMood(sent, ['Family', 'Work'])).toEqual({
		value: 4,
		tags: ['Work'],
		note: 'Two lines'
	});
});

test.each(['', '0', '11', '2.5', 'Good'])('%j is not a mood', (mood) => {
	expect(() => parseMood(form(['mood', mood], ['note', 'Kept?']), [])).toThrow('Choose a mood');
});

test('a line that’s too long is refused, not cut', () => {
	const note = 'a'.repeat(140);
	expect(parseMood(form(['mood', '1'], ['note', note]), []).note).toBe(note);
	expect(() => parseMood(form(['mood', '1'], ['note', `${note}a`]), [])).toThrow('140');
});

test('tags are one per line, without empty or repeated ones', () => {
	expect(parseTags(form(['tags', 'Garden\r\n\r\n  Slept   well \ngarden\n']))).toEqual([
		'Garden',
		'Slept well'
	]);
	expect(parseTags(form(['tags', '']))).toEqual([]);
	expect(() => parseTags(form(['tags', 'a'.repeat(31)]))).toThrow('30');
	const many = Array.from({ length: 21 }, (_, i) => `tag ${i}`).join('\n');
	expect(() => parseTags(form(['tags', many]))).toThrow('20');
});
