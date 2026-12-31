import { parseDay } from '#lib/day.ts';
import { cents } from '#lib/goal.ts';
import { countsSteps, type Period, type Tracker } from '#lib/tracker.ts';
import type { NewTracker, TrackerChanges } from './db/tracker.ts';

/** Something the person can put right. Its message is shown with the form. */
export class FormError extends Error {}

const kinds = { habit: 'at_least', budget: 'under', goal: 'reach' } as const;
export type Kind = keyof typeof kinds;

export const isKind = (value: unknown): value is Kind =>
	typeof value === 'string' && Object.hasOwn(kinds, value);

/** A form field's text without spaces around it, or '' if it's missing. */
export function text(form: FormData, name: string): string {
	const value = form.get(name);
	return typeof value === 'string' ? value.trim() : '';
}

/** An amount with up to two decimals, so that adding many of them stays exact enough. */
export function parseAmount(value: string): number {
	const amount = value === '' ? NaN : Math.round(Number(value) * 100) / 100;
	if (!(amount >= 0 && amount <= 1e9)) throw new FormError('Enter an amount as a number.');
	return amount;
}

/** A new total, or with a sign what's added or taken out: `4,200`, `+200` or `-$50`. */
export function parseChange(value: string): (total: number) => number {
	const parts = /^([+\-−]?)\$?(\d+|\d{1,3}(?:,\d{3})+)(\.\d+)?$/.exec(value.replace(/\s/g, ''));
	if (!parts) throw new FormError('Enter a number, such as 4200, +200 or -50.');
	const [, sign, whole, rest = ''] = parts;
	const amount = parseAmount(whole.replaceAll(',', '') + rest);
	if (!sign) return () => amount;
	return (total) => cents(sign === '+' ? total + amount : total - amount);
}

/** A total sent back by an undo button. It must not be rounded, so undo is exact. A goal's can be below zero. */
export function parseTotal(value: string): number | null {
	if (value === '') return null;
	const total = Number(value);
	if (!Number.isFinite(total) || Math.abs(total) > Number.MAX_SAFE_INTEGER)
		throw new FormError('That can’t be undone.');
	return total;
}

export function parseNewTracker(form: FormData): NewTracker {
	const kind = text(form, 'kind');
	if (!isKind(kind)) throw new FormError('Choose a habit, a budget or a goal.');
	const period = kind === 'goal' ? null : parsePeriod(kind, text(form, 'period'));
	const common = {
		name: parseName(form),
		rule: kinds[kind],
		period,
		dueDay: kind === 'goal' ? parseDueDay(form) : null,
		area: kind === 'goal' ? parseArea(form) : '',
		start: kind === 'goal' && text(form, 'way') === 'number' ? parseStart(form) : null,
		missingIsZero: kind === 'budget' && form.has('missingIsZero')
	};
	const steps = kind === 'goal' ? parseSteps(form) : [];
	if (steps.length > 0 && common.start === null && !text(form, 'amount'))
		return { ...common, unit: '', steps };
	const amount = parseTarget(form, common);
	needWay(common.start, amount);
	return {
		...common,
		unit: isWeeklyHabit(common) ? '' : parseUnit(form),
		amount,
		...(kind === 'goal' && { steps })
	};
}

export function parseChanges(form: FormData, tracker: Tracker): TrackerChanges {
	const onlySteps = countsSteps(tracker) && !text(form, 'amount');
	const stepNames = new Map(
		tracker.steps
			.filter((step) => form.has(`step-${step.id}`))
			.map((step) => [step.id, limit(text(form, `step-${step.id}`), 60, 'A step')])
	);
	const newSteps = tracker.rule === 'reach' ? parseSteps(form) : [];
	const left = tracker.steps.filter((step) => step.finishedDay || stepNames.get(step.id) !== '');
	if (onlySteps && left.length + newSteps.length === 0) {
		throw new FormError('Keep at least one step.');
	}
	const amount = onlySteps ? null : parseTarget(form, tracker);
	const start = tracker.start !== null && form.has('start') ? parseStart(form) : tracker.start;
	if (amount !== null) needWay(start, amount);
	return {
		name: parseName(form),
		start,
		unit: onlySteps || isWeeklyHabit(tracker) ? '' : parseUnit(form),
		dueDay: tracker.rule === 'reach' ? parseDueDay(form) : null,
		// The API doesn't send it.
		area: tracker.rule === 'reach' && form.has('area') ? parseArea(form) : tracker.area,
		missingIsZero: tracker.rule === 'under' && form.has('missingIsZero'),
		amount,
		everyDay: form.has('everyDay'),
		stepDays: new Map(
			tracker.steps.flatMap(({ id, name }) => {
				const value = text(form, `day-${id}`);
				return value ? [[id, parseDate(value, `Enter the date of “${name}” as a real day.`)]] : [];
			})
		),
		stepNames,
		newSteps
	};
}

function parseStart(form: FormData): number {
	if (!text(form, 'start')) throw new FormError('Enter where it starts.');
	return parseAmount(text(form, 'start'));
}

/** Otherwise there would be nothing to do, and no way to say how far it is. */
function needWay(start: number | null, target: number): void {
	if (start === target) throw new FormError('Choose a target that isn’t where it starts.');
}

type RuleAndPeriod = Pick<Tracker, 'rule' | 'period'>;

const isWeeklyHabit = ({ rule, period }: RuleAndPeriod) => rule === 'at_least' && period === 'week';

function parseTarget(form: FormData, tracker: RuleAndPeriod): number {
	const amount = parseAmount(text(form, 'amount'));
	if (amount === 0) throw new FormError('The amount must be more than zero.');
	if (isWeeklyHabit(tracker) && !(Number.isInteger(amount) && amount <= 7)) {
		throw new FormError('Days a week must be a whole number from 1 to 7.');
	}
	return amount;
}

function parsePeriod(kind: Kind, value: string): Period {
	if (value === 'day' || value === 'week' || (value === 'month' && kind === 'budget')) return value;
	throw new FormError('Choose how often.');
}

function parseName(form: FormData): string {
	const name = text(form, 'name');
	if (!name) throw new FormError('Enter a name.');
	return limit(name, 30, 'A name');
}

const parseUnit = (form: FormData) => limit(text(form, 'unit'), 14, 'A unit');

const parseArea = (form: FormData) => limit(text(form, 'area'), 30, 'An area');

export function parseDueDay(form: FormData): string | null {
	const value = text(form, 'dueDay');
	return value ? parseDate(value, 'Enter the date as a real day.') : null;
}

export function parseDate(value: string, message: string): string {
	const day = parseDay(value);
	if (!day) throw new FormError(message);
	return day;
}

/** One step per line. Empty lines are skipped. */
function parseSteps(form: FormData): string[] {
	const names = text(form, 'steps')
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);
	if (names.length > 50) throw new FormError('A goal can have up to 50 steps.');
	return names.map((name) => limit(name, 60, 'A step'));
}

function limit(value: string, length: number, what: string): string {
	if (value.length > length) throw new FormError(`${what} can have up to ${length} characters.`);
	return value;
}
