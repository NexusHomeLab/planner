import { expect, test } from 'vitest';
import type { Tracker } from '#lib/tracker.ts';
import {
	FormError,
	parseAmount,
	parseChange,
	parseChanges,
	parseNewTracker,
	parseTotal
} from './tracker-form.ts';

function form(fields: Record<string, string>): FormData {
	const data = new FormData();
	for (const [name, value] of Object.entries(fields)) data.set(name, value);
	return data;
}

const habit = { kind: 'habit', name: ' Drink water ', amount: '8', unit: 'glasses', period: 'day' };
const goal = {
	kind: 'goal',
	name: 'Run a 10K',
	dueDay: '2027-03-28',
	steps: 'Run 2K\r\n\r\n Run 4K'
};

test('reads a habit, a budget and a goal with steps', () => {
	expect(parseNewTracker(form(habit))).toEqual({
		name: 'Drink water',
		unit: 'glasses',
		rule: 'at_least',
		period: 'day',
		dueDay: null,
		area: '',
		start: null,
		missingIsZero: false,
		amount: 8
	});
	expect(
		parseNewTracker(form({ ...habit, kind: 'budget', period: 'month', missingIsZero: 'on' }))
	).toMatchObject({ rule: 'under', period: 'month', missingIsZero: true });
	expect(parseNewTracker(form({ ...goal, area: ' Health ' }))).toEqual({
		name: 'Run a 10K',
		unit: '',
		rule: 'reach',
		period: null,
		dueDay: '2027-03-28',
		area: 'Health',
		start: null,
		missingIsZero: false,
		steps: ['Run 2K', 'Run 4K']
	});
	expect(parseNewTracker(form({ ...goal, amount: '500', unit: '$' }))).toMatchObject({
		amount: 500,
		unit: '$',
		steps: ['Run 2K', 'Run 4K']
	});
});

test('a goal about a number has a start, up or down from there', () => {
	const weight = { kind: 'goal', name: 'Weight', way: 'number', start: '190', amount: '175' };
	expect(parseNewTracker(form(weight))).toMatchObject({ start: 190, amount: 175 });
	// A start that was typed before choosing the other way doesn't count.
	expect(parseNewTracker(form({ ...weight, way: 'total' }))).toMatchObject({ start: null });
	expect(() => parseNewTracker(form({ ...weight, start: '' }))).toThrow('where it starts');
	expect(() => parseNewTracker(form({ ...weight, amount: '190' }))).toThrow(
		'isn’t where it starts'
	);
	expect(() => parseNewTracker(form({ ...weight, amount: '', steps: 'Walk' }))).toThrow(FormError);
});

test.each([
	['4200', 4200],
	['$4,200.50', 4200.5],
	['+200', 700.1],
	['+ $1,000', 1500.1],
	['-50.1', 450],
	['−600', -99.9]
])('a check-in of %s makes 500.10 into %d', (typed, total) => {
	expect(parseChange(typed)(500.1)).toBe(total);
});

test.each(['', '+', '12,5', '1e3', '--5', '200 lb', '9999999999'])(
	'“%s” isn’t a check-in',
	(typed) => {
		expect(() => parseChange(typed)).toThrow(FormError);
	}
);

test('a weekly habit counts days, so it has no unit', () => {
	const weekly = { ...habit, period: 'week', amount: '3' };
	expect(parseNewTracker(form(weekly))).toMatchObject({ amount: 3, unit: '' });
	for (const amount of ['8', '2.5']) {
		expect(() => parseNewTracker(form({ ...weekly, amount }))).toThrow('from 1 to 7');
	}
});

test.each<[string, Record<string, string>]>([
	['Choose a habit', { ...habit, kind: 'constructor' }],
	['Enter a name', { ...habit, name: '  ' }],
	['up to 30', { ...habit, name: 'x'.repeat(31) }],
	['as a number', { ...habit, amount: '' }],
	['as a number', { ...habit, amount: 'lots' }],
	['as a number', { ...habit, amount: '-1' }],
	['as a number', { ...habit, amount: 'Infinity' }],
	['more than zero', { ...habit, amount: '0.001' }],
	['how often', { ...habit, period: 'month' }],
	['An area', { ...goal, area: 'x'.repeat(31) }],
	['real day', { ...goal, dueDay: '2027-02-30' }],
	['as a number', { ...goal, steps: ' ' }]
])('says "%s" for %j', (message, fields) => {
	expect(() => parseNewTracker(form(fields))).toThrow(message);
});

test('amounts keep two decimals', () => {
	expect(parseAmount('12.349')).toBe(12.35);
	expect(parseAmount('0')).toBe(0);
});

const run: Tracker = {
	id: 1,
	name: 'Run a 10K',
	unit: '',
	rule: 'reach',
	period: null,
	startDay: '2026-07-06',
	dueDay: null,
	archivedDay: null,
	area: '',
	start: null,
	missingIsZero: false,
	targets: [],
	steps: [
		{ id: 5, name: 'Run 2K', dueDay: null, finishedDay: null },
		{ id: 6, name: 'Run 4K', dueDay: null, finishedDay: null }
	]
};

test('changes to steps only cover that goal’s own steps', () => {
	const fields = {
		name: 'Run',
		'step-5': 'Run 3K',
		'step-6': '',
		'step-7': 'Other',
		steps: 'Run 10K'
	};
	expect(parseChanges(form(fields), run)).toMatchObject({
		amount: null,
		stepNames: new Map([
			[5, 'Run 3K'],
			[6, '']
		]),
		newSteps: ['Run 10K']
	});
	expect(() => parseChanges(form({ name: 'Run', 'step-5': '', 'step-6': '' }), run)).toThrow(
		'Keep at least one step'
	);
});

test('a step can get another date, and an empty one changes nothing', () => {
	const dates = (day: string) =>
		parseChanges(form({ name: 'Run', 'step-5': 'Run 2K', 'day-5': day, 'day-6': '' }), run);
	expect(dates('2026-07-20').stepDays).toEqual(new Map([[5, '2026-07-20']]));
	expect(() => dates('2026-02-30')).toThrow('Enter the date of “Run 2K” as a real day.');
});

test('a finished step is enough, so the others can be removed', () => {
	const started = { ...run, steps: [{ ...run.steps[0], finishedDay: '2026-07-08' }, run.steps[1]] };
	const changes = parseChanges(form({ name: 'Run', 'step-5': 'Run 2K', 'step-6': '' }), started);
	expect(changes.stepNames.get(6)).toBe('');
	expect(changes.newSteps).toEqual([]);
});

test('a new amount is only for earlier days when that’s ticked', () => {
	const water: Tracker = { ...run, rule: 'at_least', period: 'day', steps: [] };
	const fields = { name: 'Water', amount: '8' };
	expect(parseChanges(form(fields), water).everyDay).toBe(false);
	expect(parseChanges(form({ ...fields, everyDay: 'on' }), water).everyDay).toBe(true);
});

test('changes with a mistake are refused', () => {
	const water: Tracker = {
		...run,
		rule: 'at_least',
		period: 'day',
		steps: [],
		targets: [{ fromDay: '2026-07-06', amount: 8 }]
	};
	expect(() => parseChanges(form({ name: ' ', amount: '8' }), water)).toThrow('Enter a name');
	expect(() => parseChanges(form({ name: 'Water', amount: 'lots' }), water)).toThrow('as a number');
});

test('a total to undo to isn’t rounded, and nothing isn’t zero', () => {
	expect(parseTotal(String(0.1 + 0.2))).toBe(0.1 + 0.2);
	expect([parseTotal(''), parseTotal('0')]).toEqual([null, 0]);
	// The total of a goal can go down.
	expect(parseTotal('-50.1')).toBe(-50.1);
	for (const value of ['x', 'Infinity', '-Infinity'])
		expect(() => parseTotal(value)).toThrow('undone');
});

test('an area only changes when the form has it', () => {
	const goal = { ...run, area: 'Health' };
	expect(parseChanges(form({ name: 'Run' }), goal).area).toBe('Health');
	expect(parseChanges(form({ name: 'Run', area: '' }), goal).area).toBe('');
});
