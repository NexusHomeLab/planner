import type { TodoFields } from './db/todo.ts';
import { FormError, parseDueDay, text } from './tracker-form.ts';

export function parseTodo(form: FormData): TodoFields {
	const name = text(form, 'name');
	if (!name) throw new FormError('Enter what there is to do.');
	if (name.length > 100) throw new FormError('A to-do can have up to 100 characters.');
	return { name, dueDay: parseDueDay(form), minutes: parseMinutes(text(form, 'minutes')) };
}

function parseMinutes(value: string): number | null {
	if (value === '') return null;
	const minutes = Number(value);
	if (!(Number.isInteger(minutes) && minutes >= 1 && minutes <= 1440)) {
		throw new FormError('Minutes must be a whole number from 1 to 1,440.');
	}
	return minutes;
}
