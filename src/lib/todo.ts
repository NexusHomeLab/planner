import { daysBetween } from './day.ts';
import { formatNear } from './format.ts';

export interface Todo {
	id: number;
	name: string;
	dueDay: string | null;
	/** An estimate of how long it takes, or null. */
	minutes: number | null;
	addedDay: string;
	/** The day it was finished, or null. */
	finishedDay: string | null;
	/** Whether it can wait. Otherwise it's on the list of today until it's finished. */
	inBacklog: boolean;
}

/** A step of a goal on the list. */
export interface StepTodo {
	id: number;
	name: string;
	dueDay: string | null;
	finishedDay: string | null;
	goal: { id: number; name: string; daysLeft: number | null };
}

type Dated = Pick<Todo, 'dueDay' | 'finishedDay'>;

/** Late steps of goals first, then what's due by now, and what's finished last. The others stay in the order they were added. */
export function inOrder<T extends Dated>(todos: T[], today: string): T[] {
	const place = (todo: T) => {
		const { finishedDay, dueDay } = todo;
		if (finishedDay) return '3';
		if (!dueDay || dueDay > today) return '2';
		return `${'goal' in todo && dueDay < today ? 0 : 1}${dueDay}`;
	};
	const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
	return todos.toSorted((a, b) => compare(place(a), place(b)));
}

export const isLate = ({ dueDay, finishedDay }: Dated, today: string) =>
	finishedDay === null && dueDay !== null && dueDay < today;

/** `Due today`, `3 days late` or `By 5 January`. */
export function dueText(dueDay: string, today: string): string {
	const left = daysBetween(today, dueDay);
	if (left === 0) return 'Due today';
	return left > 0 ? `By ${formatNear(dueDay, today)}` : `${count(-left, 'day')} late`;
}

/** `added 6 days ago`, `added 3 weeks ago` or `added 2 months ago`. */
export function addedText(addedDay: string, today: string): string {
	const days = daysBetween(addedDay, today);
	if (days <= 0) return 'added today';
	if (days === 1) return 'added yesterday';
	if (days < 14) return `added ${days} days ago`;
	if (days < 60) return `added ${Math.floor(days / 7)} weeks ago`;
	return `added ${Math.floor(days / 30)} months ago`;
}

const count = (number: number, what: string) => `${number} ${what}${number === 1 ? '' : 's'}`;
