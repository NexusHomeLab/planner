import { expect, test } from 'vitest';
import { parseTodo } from './todo-form.ts';

function form(fields: Record<string, string>): FormData {
	const data = new FormData();
	for (const [name, value] of Object.entries(fields)) data.set(name, value);
	return data;
}

test('a to-do needs only a name', () => {
	expect(parseTodo(form({ name: ' Call the dentist ' }))).toEqual({
		...{ name: 'Call the dentist', dueDay: null, minutes: null }
	});
	expect(parseTodo(form({ name: 'Call', dueDay: '2026-12-31', minutes: '10' }))).toEqual({
		...{ name: 'Call', dueDay: '2026-12-31', minutes: 10 }
	});
});

test.each([
	[{ name: ' ' }, 'Enter what there is to do.'],
	[{ name: 'x'.repeat(101) }, 'up to 100 characters'],
	[{ name: 'x', dueDay: '2026-02-30' }, 'real day'],
	...['0', '-5', '1.5', '1441', 'x'].map((minutes): [Record<string, string>, string] => [
		{ name: 'x', minutes },
		'whole number'
	])
])('%j can’t be saved', (fields, message) => {
	expect(() => parseTodo(form(fields))).toThrow(message);
});
