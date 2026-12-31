import { expect, test } from 'vitest';
import {
	fellDay,
	isLateStep,
	measurements,
	milestones,
	reachedDay,
	runningTotals,
	spreadDays,
	steadyPace,
	whyNot
} from './goal.ts';

test('there’s a milestone at the end of each month, and on the due day', () => {
	const marks = milestones('2026-10-01', '2027-06-30', 900);
	expect(marks.map(({ day }) => day)).toEqual([
		...['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28'],
		...['2027-03-31', '2027-04-30', '2027-05-31', '2027-06-30']
	]);
	expect(marks[4]).toEqual({ amount: 500, day: '2027-02-28' });
	expect(marks[8].amount).toBe(900);
});

test('a short goal has one for each week, and a long one for each quarter', () => {
	expect(milestones('2026-12-01', '2026-12-25', 100).map(({ day }) => day)).toEqual([
		...['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-25']
	]);
	expect(milestones('2026-12-01', '2027-12-15', 100).map(({ day }) => day)).toEqual([
		...['2026-12-31', '2027-03-31', '2027-06-30', '2027-09-30', '2027-12-15']
	]);
});

test('without a due day there are four, and on its first day just one', () => {
	expect(milestones('2026-12-01', null, 50)).toEqual(
		[12.5, 25, 37.5, 50].map((amount) => ({ amount, day: null }))
	);
	expect(milestones('2026-12-01', '2026-12-01', 50)).toEqual([{ amount: 50, day: '2026-12-01' }]);
	expect(milestones('2026-12-02', '2026-12-01', 50)).toEqual([{ amount: 50, day: '2026-12-01' }]);
});

test('the pace says how far ahead or behind the total is', () => {
	expect(steadyPace(450, 900, 1 / 3)).toEqual({ amount: 300, ahead: 150 });
	expect(steadyPace(2, 10, 0.333)).toEqual({ amount: 3.33, ahead: -1.33 });
	expect(steadyPace(1000, 900, 1)).toEqual({ amount: 900, ahead: 100 });
});

test('days are spread evenly, and the last one is the last day', () => {
	expect(spreadDays('2026-12-01', '2026-12-11', 3)).toEqual([
		...['2026-12-04', '2026-12-08', '2026-12-11']
	]);
	expect(spreadDays('2026-12-01', '2026-12-02', 3)).toEqual([
		...['2026-12-01', '2026-12-02', '2026-12-02']
	]);
	expect(spreadDays('2026-12-01', '2026-12-11', 0)).toEqual([]);
});

const step = (finishedDay: string | null = null) => ({
	...{ id: 1, name: 'Run 4 km', dueDay: '2026-12-27', finishedDay }
});

test('a step is late from the day after its date, and the goal falls after 7 more days', () => {
	const goal = { name: 'Run 10 km', steps: [step()] };
	const states = ['2026-12-27', '2026-12-28', '2027-01-03', '2027-01-04', '2027-02-01'].map(
		(day) => [isLateStep(goal.steps[0], day), fellDay(goal, day)]
	);
	expect(states).toEqual([
		[false, null],
		[true, null],
		[true, null],
		[true, '2027-01-04'],
		[true, '2027-01-04']
	]);
	expect(fellDay({ steps: [{ ...step(), dueDay: null }] }, '2030-01-01')).toBeNull();
});

test('finishing a late step in time repairs it, and an earlier day still shows it was late', () => {
	const finished = step('2027-01-03');
	expect(isLateStep(finished, '2027-01-02')).toBe(true);
	expect(isLateStep(finished, '2027-01-03')).toBe(false);
	expect(fellDay({ steps: [finished] }, '2027-02-01')).toBeNull();
});

test('nothing can be finished or taken back once a goal has fallen', () => {
	const open = { ...step(), id: 2, dueDay: '2027-02-28' };
	const goal = { name: 'Run 10 km', steps: [step(), open] };
	expect(whyNot(goal, open, true, '2027-01-03')).toBeUndefined();
	const fell = '“Run 10 km” fell on 4 January. Rebuild it on the Goals page first.';
	expect(whyNot(goal, open, true, '2027-01-04')).toBe(fell);

	const done = { name: 'Run 10 km', steps: [step('2026-12-20'), open] };
	expect(whyNot(done, done.steps[0], false, '2027-01-03')).toBeUndefined();
	expect(whyNot(done, done.steps[0], false, '2027-01-04')).toContain('can’t be taken back');
});

test('each check-in has the total after it, also when something was taken out', () => {
	const entries = new Map([
		['2026-12-01', 300],
		['2026-12-10', 200.1],
		['2026-12-20', -50.1],
		['2026-12-30', 20]
	]);
	const totals = (last: string) => runningTotals(entries, '2026-12-01', last).map((on) => on.total);
	expect(totals('2026-12-30')).toEqual([300, 500.1, 450, 470]);
	expect(totals('2026-12-05')).toEqual([300]);
});

test('a goal is reached when its last step is done or its total gets to the target', () => {
	const steps = {
		startDay: '2026-12-01',
		start: null,
		targets: [],
		steps: [step('2026-12-20'), step('2026-12-12')]
	};
	const none = new Map<string, number>();
	expect(reachedDay(steps, none, '2026-12-19')).toBeNull();
	expect(reachedDay(steps, none, '2026-12-30')).toBe('2026-12-20');
	expect(
		reachedDay({ ...steps, steps: [step('2026-12-20'), step()] }, none, '2026-12-30')
	).toBeNull();

	const goal = (amount: number) => ({
		...steps,
		steps: [],
		targets: [{ fromDay: '2026-12-01', amount }]
	});
	const entries = new Map([
		['2026-12-02', 500],
		['2026-12-10', 400],
		['2026-12-15', -600]
	]);
	expect(reachedDay(goal(900), entries, '2026-12-09')).toBeNull();
	// The bike is bought after that.
	expect(reachedDay(goal(900), entries, '2026-12-30')).toBe('2026-12-10');
	expect(reachedDay(goal(901), entries, '2026-12-30')).toBeNull();
});

test('a number that goes down is reached at or below the target, and stays reached', () => {
	const goal = {
		startDay: '2026-12-01',
		start: 190,
		targets: [{ fromDay: '2026-12-01', amount: 175 }],
		steps: []
	};
	const entries = new Map([
		['2026-12-20', 176],
		['2026-12-10', 175],
		['2026-12-05', 180]
	]);
	expect(reachedDay(goal, entries, '2026-12-09')).toBeNull();
	expect(reachedDay(goal, entries, '2026-12-30')).toBe('2026-12-10');
	expect(reachedDay({ ...goal, start: 170 }, entries, '2026-12-09')).toBe('2026-12-05');
	expect(milestones('2026-12-01', '2026-12-25', 175, 190).map(({ amount }) => amount)).toEqual([
		...[186.3, 182.5, 178.8, 175]
	]);
	expect(steadyPace(184, 175, 0.5, 190)).toEqual({ amount: 182.5, ahead: -1.5 });
	expect(steadyPace(180, 175, 0.5, 190)).toEqual({ amount: 182.5, ahead: 2.5 });
});

test('the average is of what was measured in 7 days, not of the days between', () => {
	const entries = new Map([
		['2026-12-08', 182],
		['2026-12-01', 190],
		['2026-12-07', 186],
		['2026-11-30', 200]
	]);
	expect(measurements(entries, '2026-12-01', '2026-12-08')).toEqual([
		{ day: '2026-12-01', amount: 190, average: 190 },
		{ day: '2026-12-07', amount: 186, average: 188 },
		{ day: '2026-12-08', amount: 182, average: 184 }
	]);
});
