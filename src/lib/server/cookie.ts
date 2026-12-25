import type { Cookies } from '@sveltejs/kit';
import { isTheme, type Theme } from '#lib/theme.ts';
import { sessionDays } from './db/session.ts';

// Apps on the same host share cookies even on different ports, so the name says whose it is.
const name = 'planner_session';

export const readSessionCookie = (cookies: Cookies) => cookies.get(name);

export function setSessionCookie(cookies: Cookies, url: URL, token: string): void {
	cookies.set(name, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		// Browsers drop secure cookies on a plain http address, which a home server may use.
		secure: url.protocol === 'https:',
		maxAge: sessionDays * 24 * 60 * 60
	});
}

export function clearSessionCookie(cookies: Cookies, url: URL): void {
	cookies.delete(name, { path: '/', secure: url.protocol === 'https:' });
}

const themeName = 'planner_theme';

export function readThemeCookie(cookies: Cookies): Theme {
	const theme = cookies.get(themeName);
	return isTheme(theme) ? theme : 'auto';
}

export function setThemeCookie(cookies: Cookies, url: URL, theme: Theme): void {
	cookies.set(themeName, theme, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		// Browsers keep a cookie for 400 days at most.
		maxAge: 400 * 24 * 60 * 60
	});
}
