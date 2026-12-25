import { expect, test } from 'vitest';
import { parseLabels, parseMood } from './mood-form.ts';

const none = { feelings: [], tags: [] };

function form(...fields: [string, string][]): FormData {
	const data = new FormData();
	for (const [name, value] of fields) data.append(name, value);
	return data;
}

test('a mood has a value, known feelings and tags, and one line', () => {
	const sent = form(
		['mood', '4'],
		['feeling', 'Anxious'],
		['feeling', 'Work'],
		['tag', 'Work'],
		['tag', 'Invented'],
		['note', ' Two\r\nlines ']
	);
	expect(parseMood(sent, { feelings: ['Anxious', 'Calm'], tags: ['Family', 'Work'] })).toEqual({
		value: 4,
		feelings: ['Anxious'],
		tags: ['Work'],
		note: 'Two lines'
	});
});

test.each(['', '0', '11', '2.5', 'Good'])('%j is not a mood', (mood) => {
	expect(() => parseMood(form(['mood', mood], ['note', 'Kept?']), none)).toThrow('Choose a mood');
});

test('a line that’s too long is refused, not cut', () => {
	const note = 'a'.repeat(140);
	expect(parseMood(form(['mood', '1'], ['note', note]), none).note).toBe(note);
	expect(() => parseMood(form(['mood', '1'], ['note', `${note}a`]), none)).toThrow('140');
});

const list = [
	{ id: 5, name: 'Calm' },
	{ id: 6, name: 'Sad' }
];

test('labels can be renamed, removed and added', () => {
	const sent = form(
		['label-5', ' At   ease '],
		['label-6', ''],
		['label-7', 'Someone else’s'],
		['added', 'Bored\r\n\r\n  bored\nat ease\nSad']
	);
	expect(parseLabels(sent, list)).toEqual({
		names: new Map([
			[5, 'At ease'],
			[6, '']
		]),
		added: ['Bored', 'Sad']
	});
	expect(parseLabels(form(), list)).toEqual({ names: new Map(), added: [] });
});

test('labels that are repeated, too long or too many are refused', () => {
	expect(() => parseLabels(form(['label-5', 'sad']), list)).toThrow('twice');
	expect(() => parseLabels(form(['label-5', 'a'.repeat(31)]), list)).toThrow('30 characters');
	expect(() => parseLabels(form(['added', 'a'.repeat(31)]), list)).toThrow('30 characters');
	const many = Array.from({ length: 29 }, (_, i) => `name ${i}`).join('\n');
	expect(() => parseLabels(form(['added', many]), list)).toThrow('30 names');
});
