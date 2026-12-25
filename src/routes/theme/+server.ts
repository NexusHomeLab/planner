import { error, redirect } from '@sveltejs/kit';
import { setThemeCookie } from '#lib/server/cookie.ts';
import { isTheme } from '#lib/theme.ts';
import type { RequestHandler } from './$types';

/** Remembers the choice on this device and reloads the page it was made on. */
export const POST: RequestHandler = async ({ cookies, request, url }) => {
	const form = await request.formData();
	const theme = form.get('theme');
	if (!isTheme(theme)) error(400, 'Choose auto, light or dark.');
	setThemeCookie(cookies, url, theme);

	// Only ever goes to a page of this app.
	const page = form.get('page');
	const to = typeof page === 'string' && URL.canParse(page, url) ? new URL(page, url) : undefined;
	redirect(
		303,
		to?.origin === url.origin ? `/${to.pathname.replace(/^\/+/, '')}${to.search}` : '/'
	);
};
