import { expect, test } from 'vitest';
import { lineFor } from './request-log.ts';

const line = (method: string, route: string | null, search: string, status: number) =>
	lineFor(method, route, new URLSearchParams(search), status, 4.2);

test('changes and what failed have a line, and opening a page has none', () => {
	expect(line('POST', '/api/log/amount', '', 200)).toBe('POST /api/log/amount 200 4 ms');
	expect(line('POST', '/(today)', '/addTodo&day=2026-07-08', 200)).toBe('POST /?/addTodo 200 4 ms');
	expect(line('GET', '/progress', 'by=year', 500)).toBe('GET /progress 500 4 ms');
	expect(line('GET', '/health', '', 200)).toBeUndefined();
	expect(line('HEAD', '/', '', 303)).toBeUndefined();
});

test('nothing from the address is in it', () => {
	expect(line('POST', '/invite/[token]', 'name=Robin', 400)).toBe('POST /invite/[token] 400 4 ms');
	expect(line('GET', null, 'name=Robin', 404)).toBe('GET (no such address) 404 4 ms');
});
