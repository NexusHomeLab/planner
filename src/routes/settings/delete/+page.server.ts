import { fail } from '@sveltejs/kit';
import { countAll, deleteAll } from '#lib/server/db/export.ts';
import { db } from '#lib/server/db/index.ts';
import { tooManyTries, withPassword } from '#lib/server/login.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => ({
	counts: countAll(db(), signedIn(locals).id)
});

export const actions: Actions = {
	delete: async ({ request, locals }) => {
		const { username } = signedIn(locals);
		const password = (await request.formData()).get('password');
		const wrong = 'That isn’t your password. Nothing was deleted.';
		if (typeof password !== 'string' || password.length > 1000) {
			return fail(400, { message: wrong });
		}
		const result = await withPassword(db(), username, password, new Date(), (id) =>
			deleteAll(db(), id)
		);
		if ('waitSeconds' in result) return fail(429, { message: tooManyTries(result.waitSeconds) });
		if ('wrong' in result) return fail(400, { message: wrong });
		return { deleted: true };
	}
};
