import { db } from '#lib/server/db/index.ts';
import { answerMcp } from '#lib/server/mcp.ts';
import { withKey } from '#lib/server/signed-in.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = ({ locals, request }) =>
	answerMcp(db(), withKey(locals), request);
