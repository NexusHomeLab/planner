import type { Event } from './db/event.ts';
import { FormError, text } from './tracker-form.ts';

export function parseEvent(form: FormData, day: string): Omit<Event, 'id'> {
	const title = text(form, 'title').replace(/\s+/g, ' ');
	if (!title) throw new FormError('Give the event a name.');
	if (title.length > 80) throw new FormError('The name can have at most 80 characters.');
	const time = text(form, 'time');
	if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
		throw new FormError('Enter a time, or none.');
	return { day, time: time || null, title };
}
