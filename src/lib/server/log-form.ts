import type { LogFields } from './db/log.ts';
import { oneLine } from './mood-form.ts';
import { FormError, text } from './tracker-form.ts';

const longest = 500;

/** A note or an event. Anything else that was chosen is a note. */
export function parseLogEntry(form: FormData): LogFields {
	const entry = oneLine(text(form, 'text'));
	if (!entry) throw new FormError('Write something first.');
	if (entry.length > longest) {
		throw new FormError(`An entry can have up to ${longest} characters.`);
	}
	return { kind: text(form, 'kind') === 'event' ? 'event' : 'note', text: entry };
}
