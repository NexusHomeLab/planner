import { isRedirect, json, redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { readSessionCookie, readThemeCookie } from '#lib/server/cookie.ts';
import { removeOldActivity } from '#lib/server/db/activity.ts';
import { useKey } from '#lib/server/db/api-key.ts';
import { removeOldRequests } from '#lib/server/db/done-request.ts';
import { db } from '#lib/server/db/index.ts';
import { sessionUser } from '#lib/server/db/session.ts';
import { hasUsers } from '#lib/server/db/user.ts';
import { lineFor } from '#lib/server/request-log.ts';
import { offerSetup } from '#lib/server/setup.ts';

// Open the database now, so a problem with it stops the app at start and not at the first request.
export const init: ServerInit = () => {
	offerSetup(db());
	cleanUp();
	setInterval(cleanUp, 24 * 60 * 60 * 1000).unref();
};

/** A problem here, such as a full disk, shouldn't stop the app. The next day tries again. */
function cleanUp() {
	try {
		removeOldActivity(db(), new Date());
		removeOldRequests(db(), new Date());
	} catch (problem) {
		console.error(problem);
	}
}

/** For other apps. These take an access key and never a session, and pages never take a key. */
const forKeys = /^\/(api|mcp)(\/|$)/;

/** SvelteKit writes unexpected errors to the log by itself. */
export const handle: Handle = async (input) => {
	const { request, route, url } = input.event;
	const start = performance.now();
	const log = (status: number) => {
		const ms = performance.now() - start;
		const line = lineFor(request.method, route.id, url.searchParams, status, ms);
		if (line) console.log(line);
	};
	try {
		const response = await answer(input);
		log(response.status);
		return response;
	} catch (problem) {
		log(isRedirect(problem) ? problem.status : 500);
		throw problem;
	}
};

const answer: Handle = async ({ event, resolve }) => {
	// An address can be written in several ways, but a route only has one id.
	if (forKeys.test(event.route.id ?? event.url.pathname)) {
		const key = event.request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
		event.locals.key = key ? useKey(db(), key, new Date()) : undefined;
		if (!event.locals.key) {
			return json(
				{ message: 'This needs an access key that works.' },
				{ status: 401, headers: { 'www-authenticate': 'Bearer', 'cache-control': 'no-store' } }
			);
		}
		// Not the error page, which is for people.
		if (!event.route.id) return json({ message: 'There is no such address.' }, { status: 404 });
	} else {
		const token = readSessionCookie(event.cookies);
		event.locals.user = token ? sessionUser(db(), token, new Date()) : undefined;
		if (!event.locals.user && event.route.id !== '/health') {
			// Until someone has an account there's nothing to log in to.
			const open = hasUsers(db()) ? ['/login', '/login/forgotten', '/invite/[token]'] : ['/setup'];
			if (!open.includes(event.route.id ?? '')) redirect(303, open[0]);
		}
	}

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
