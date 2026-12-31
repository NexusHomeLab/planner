import { error, fail } from '@sveltejs/kit';
import { levelsFor, type Access, type Part } from '#lib/access.ts';
import { createKey, listKeys, revokeKey } from '#lib/server/db/api-key.ts';
import { db } from '#lib/server/db/index.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	keys: listKeys(db(), signedIn(locals).id)
});

export const actions: Actions = {
	create: async ({ locals, request, url }) => {
		const { id: userId } = signedIn(locals);
		const form = await request.formData();
		const name = text(form, 'name');
		if (!name) return fail(400, { message: 'Enter a name.' });
		if (name.length > 30) return fail(400, { message: 'A name can have up to 30 characters.' });

		/** Anything that isn't a level gives no access. */
		const level = (part: Part) => {
			const value = text(form, part);
			return levelsFor(part).find((level) => level === value) ?? 'none';
		};
		const access: Access = {
			habits: level('habits'),
			budgets: level('budgets'),
			mood: level('mood'),
			notes: level('notes'),
			todos: level('todos'),
			suggestions: level('suggestions')
		};
		if (Object.values(access).every((level) => level === 'none')) {
			return fail(400, { message: 'Choose at least one thing the key can read.' });
		}
		// Outside the answer that's kept, because nobody may find a key in the database.
		let key = '';
		onceFrom(userId, url, form, () => {
			key = createKey(db(), userId, name, access);
		});
		if (key) return { created: { name, key } };
		return {
			message: `${name} was already created. If you didn’t copy it, revoke it and create another one.`
		};
	},
	revoke: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const id = Number(text(await request.formData(), 'key'));
		if (!revokeKey(db(), userId, id)) error(404, 'There is no such key.');
		return { message: 'Key revoked. It no longer works.' };
	}
};
