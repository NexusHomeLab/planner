import { error } from '@sveltejs/kit';
import { localDay } from '#lib/day.ts';
import type { KeyUse } from './db/api-key.ts';
import type { User } from './db/user.ts';

/** The signed-in person and what day it is for them. Pages without a session never get here. */
export function signedIn(locals: App.Locals): User & { today: string } {
	if (!locals.user) error(401);
	return { ...locals.user, today: localDay(new Date(), locals.user.timeZone) };
}

/** Whose key it is, what it may do and what day it is for them. The API never gets here without a key. */
export function withKey(locals: App.Locals): KeyUse & { today: string } {
	if (!locals.key) error(401);
	return { ...locals.key, today: localDay(new Date(), locals.key.user.timeZone) };
}
