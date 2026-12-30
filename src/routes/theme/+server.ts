import { error, redirect } from '@sveltejs/kit';
import { setThemeCookie } from '#lib/server/cookie.ts';
import { isTheme } from '#lib/theme.ts';
import type { RequestHandler } from './$types';

/** Remembers the choice on this device and loads Settings again, in the new colours. */
export const POST: RequestHandler = async ({ cookies, request, url }) => {
	const theme = (await request.formData()).get('theme');
	if (!isTheme(theme)) error(400, 'Choose auto, light or dark.');
	setThemeCookie(cookies, url, theme);
	redirect(303, '/settings');
};
