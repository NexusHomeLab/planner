import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Access keys were here before they moved to Settings. Bookmarks and older guides still lead to them. */
export const GET: RequestHandler = ({ url }) =>
	redirect(308, `/settings${url.pathname}${url.search}`);
