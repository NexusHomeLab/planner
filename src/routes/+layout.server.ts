import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	username: locals.user?.username,
	theme: locals.theme
});
