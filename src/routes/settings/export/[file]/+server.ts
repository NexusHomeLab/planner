import { error } from '@sveltejs/kit';
import { toCsv } from '#lib/server/csv.ts';
import { exportAll, exportSheet, isSheet } from '#lib/server/db/export.ts';
import { db } from '#lib/server/db/index.ts';
import { signedIn } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

/** `everything.json`, or one of the sheets such as `moods.csv`, as a download. */
export const GET: RequestHandler = ({ locals, params }) => {
	const { id: userId, today } = signedIn(locals);
	const [name, type, ...others] = params.file.split('.');
	const download = (body: string, contentType: string) =>
		new Response(body, {
			headers: {
				'content-type': `${contentType}; charset=utf-8`,
				'content-disposition': `attachment; filename="pillar-${name}-${today}.${type}"`
			}
		});
	if (others.length === 0 && name === 'everything' && type === 'json') {
		const all = { exportedOn: today, ...exportAll(db(), userId) };
		return download(JSON.stringify(all, null, '\t'), 'application/json');
	}
	if (others.length === 0 && type === 'csv' && isSheet(name)) {
		const { columns, rows } = exportSheet(db(), userId, name);
		return download(toCsv(columns, rows), 'text/csv');
	}
	error(404, 'There is no such file.');
};
