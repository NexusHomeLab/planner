import { moods, type Mood } from '#lib/mood.ts';
import { FormError, text } from './tracker-form.ts';

/** `allowed` holds the tags to choose from. Others are left out. */
export function parseMood(form: FormData, allowed: string[]): Mood {
	const value = Number(text(form, 'mood'));
	if (!Number.isInteger(value) || value < 1 || value > moods.length) {
		throw new FormError('Choose a mood first.');
	}
	const note = oneLine(text(form, 'note'));
	if (note.length > 140) throw new FormError('The line can have at most 140 characters.');
	return { value, note, tags: allowed.filter((tag) => form.getAll('tag').includes(tag)) };
}

/** One tag per line. Empty lines and repeated tags are left out. */
export function parseTags(form: FormData): string[] {
	const names = new Map<string, string>();
	for (const line of text(form, 'tags').split('\n')) {
		const name = oneLine(line);
		if (name.length > 30) throw new FormError('A tag can have at most 30 characters.');
		const key = name.toLowerCase();
		if (name && !names.has(key)) names.set(key, name);
	}
	if (names.size > 20) throw new FormError('You can have at most 20 tags.');
	return [...names.values()];
}

const oneLine = (value: string) => value.trim().replace(/\s+/g, ' ');
