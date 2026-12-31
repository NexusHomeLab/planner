import { error } from '@sveltejs/kit';
import { formatTime } from '#lib/format.ts';
import { cancelInvitation, createInvitation, listInvitations } from '#lib/server/db/invitation.ts';
import { db } from '#lib/server/db/index.ts';
import { onceFrom } from '#lib/server/once-from.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import { text } from '#lib/server/tracker-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
	const { id: userId, timeZone } = signedIn(locals);
	return {
		invitations: listInvitations(db(), userId, new Date()).map(({ id, expiresAt }) => ({
			id,
			until: formatTime(expiresAt, timeZone)
		}))
	};
};

export const actions: Actions = {
	create: async ({ locals, request, url }) => {
		const { id: userId } = signedIn(locals);
		// Outside the answer that's kept, because nobody may find a link in the database.
		let token = '';
		onceFrom(userId, url, await request.formData(), () => {
			token = createInvitation(db(), userId, new Date());
		});
		if (!token) return { repeated: true };
		return { link: new URL(`/invite/${token}`, url).href };
	},
	cancel: async ({ locals, request }) => {
		const { id: userId } = signedIn(locals);
		const id = Number(text(await request.formData(), 'invitation'));
		if (!cancelInvitation(db(), userId, id)) error(404, 'There is no such invitation.');
		return { cancelled: true };
	}
};
