import { expect, test } from 'vitest';
import { addedText, dueText, inOrder, isLate, type Todo } from './todo.ts';

const today = '2026-12-30';
const todo = (name: string, changes: Partial<Todo> = {}): Todo => ({
	id: 1,
	name,
	dueDay: null,
	minutes: null,
	addedDay: '2026-12-01',
	finishedDay: null,
	inBacklog: false,
	...changes
});

test('what’s due comes first, and what’s finished last', () => {
	const todos = [
		todo('finished', { finishedDay: today, dueDay: '2026-12-01' }),
		todo('no due day'),
		todo('next week', { dueDay: '2027-01-06' }),
		todo('today', { dueDay: today }),
		todo('late', { dueDay: '2026-12-27' })
	];
	expect(inOrder(todos, today).map(({ name }) => name)).toEqual([
		...['late', 'today', 'no due day', 'next week', 'finished']
	]);
	expect(todos.filter((one) => isLate(one, today)).map(({ name }) => name)).toEqual(['late']);
});

test('a late step of a goal comes before everything else', () => {
	const goal = { id: 1, name: 'Run 10 km', daysLeft: 60 };
	const todos = [
		todo('late to-do', { dueDay: '2026-12-01' }),
		{ ...todo('step for today', { dueDay: today }), goal },
		{ ...todo('late step', { dueDay: '2026-12-27' }), goal }
	];
	expect(inOrder(todos, today).map(({ name }) => name)).toEqual([
		...['late step', 'late to-do', 'step for today']
	]);
});

test.each([
	['2026-12-30', 'Due today'],
	['2026-12-29', '1 day late'],
	['2026-12-27', '3 days late'],
	['2027-01-05', 'By 5 January'],
	['2027-12-28', 'By 28 December 2027']
])('due on %s says %s', (day, text) => {
	expect(dueText(day, today)).toBe(text);
});

test.each([
	['2026-12-30', 'added today'],
	['2026-12-29', 'added yesterday'],
	['2026-12-24', 'added 6 days ago'],
	['2026-12-09', 'added 3 weeks ago'],
	['2026-10-29', 'added 2 months ago'],
	// Someone moved to a time zone where it's still the day before.
	['2026-12-31', 'added today']
])('added on %s says %s', (day, text) => {
	expect(addedText(day, today)).toBe(text);
});
