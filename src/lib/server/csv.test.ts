import { expect, test } from 'vitest';
import { toCsv } from './csv.ts';

/** The one cell of a table with one row. */
const cell = (value: unknown) => toCsv(['a'], [{ a: value }]).slice('\uFEFFa\r\n'.length, -2);

test('a table has its columns first, and nothing for what’s missing', () => {
	const rows = [
		{ day: '2026-07-08', amount: 1.5, note: null },
		{ day: '2026-07-09', amount: -2 }
	];
	expect(toCsv(['day', 'amount', 'note'], rows)).toBe(
		'\uFEFFday,amount,note\r\n2026-07-08,1.5,\r\n2026-07-09,-2,\r\n'
	);
});

test('commas, quotes and new lines stay in their cell', () => {
	expect(cell('Tea, "green"\nor black')).toBe('"Tea, ""green""\nor black"');
	expect(cell('Zoë')).toBe('Zoë');
});

test.each(['=1+1', '+1', '-1', '@SUM(A1)', ' =1+1', '\t=1+1', "'=1+1"])(
	'the text %j isn’t a formula',
	(text) => {
		expect(cell(text)).toBe(`'${text}`);
	}
);

test('a formula with a comma is quoted too', () => {
	expect(cell('=HYPERLINK("x","y")')).toBe(`"'=HYPERLINK(""x"",""y"")"`);
});
