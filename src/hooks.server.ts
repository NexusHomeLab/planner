import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { readSessionCookie, readThemeCookie } from '#lib/server/cookie.ts';
import { db } from '#lib/server/db/index.ts';
import { sessionUser } from '#lib/server/db/session.ts';

// Open the database now, so a problem with it stops the app at start and not at the first request.
export const init: ServerInit = () => {
	db();
};

// Everything needs a session, including pages added later, unless it's named here.
const withoutSession: (string | null)[] = ['/login', '/health'];

export const handle: Handle = async ({ event, resolve }) => {
	const token = readSessionCookie(event.cookies);
	event.locals.user = token ? sessionUser(db(), token, new Date()) : undefined;

	if (!event.locals.user && !withoutSession.includes(event.route.id)) redirect(303, '/login');

	const theme = readThemeCookie(event.cookies);
	event.locals.theme = theme;
	const response = await resolve(event, {
		// The first HTML already has the right colours, so the wrong ones never flash.
		transformPageChunk: ({ html }) =>
			html
				.replace('%theme%', theme)
				.replace('%color-scheme%', theme === 'auto' ? 'light dark' : theme)
	});
	// After logging out, the back button must not show someone's page from the browser's memory.
	response.headers.set('cache-control', 'private, no-store');
	return response;
};
