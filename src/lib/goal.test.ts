import { expect, test } from 'vitest';
import { milestones, spreadDays, steadyPace } from './goal.ts';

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
