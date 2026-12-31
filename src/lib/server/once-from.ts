import { once } from './db/done-request.ts';
import { db } from './db/index.ts';
import { text } from './tracker-form.ts';

/** Does what a form with a `RequestId` asks for. When it's sent again, that gets the first answer. See `once`. */
export const onceFrom = <T>(userId: number, url: URL, form: FormData, run: () => T): T =>
	once(
		db(),
		userId,
		text(form, 'requestId'),
		[url.pathname, url.search, [...form].filter(([name]) => name !== 'requestId')],
		run
	);
