/**
 * The line in the log for a change or a request that failed, or nothing for anything else. It names the route and never the
 * address, because an invitation has its secret there.
 */
export function lineFor(
	method: string,
	route: string | null,
	search: URLSearchParams,
	status: number,
	ms: number
): string | undefined {
	if (status < 400 && (method === 'GET' || method === 'HEAD')) return undefined;
	const page = route === null ? '(no such address)' : route.replace(/\/\(\w+\)/, '') || '/';
	// Which form it was, such as `/addTodo`.
	const action = [...search.keys()].find((key) => /^\/\w+$/.test(key));
	return `${method} ${page}${action ? `?${action}` : ''} ${status} ${Math.round(ms)} ms`;
}
