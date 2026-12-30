/** Without this, Excel takes the letters outside English for something else. */
const byteOrderMark = '\uFEFF';

/** A spreadsheet runs a text that starts like this as a formula. */
const looksLikeFormula = /^[\s']*[=+\-@]/;

/** A table for Numbers and other spreadsheets. */
export function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
	const lines = [columns, ...rows.map((row) => columns.map((column) => row[column]))];
	return byteOrderMark + lines.map((line) => `${line.map(cell).join(',')}\r\n`).join('');
}

function cell(value: unknown): string {
	if (typeof value === 'number') return String(value);
	const text = typeof value === 'string' ? value : '';
	// The apostrophe makes it a text again.
	const safe = looksLikeFormula.test(text) ? `'${text}` : text;
	return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
