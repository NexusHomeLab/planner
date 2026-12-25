import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

type Rgb = [number, number, number];

/** The variable's colour in one mode, as red, green and blue from 0 to 255. */
function color(name: string, mode: 'light' | 'dark'): Rgb {
	const value = new RegExp(`--${name}: (.+);`).exec(css)?.[1];
	const pair = /^light-dark\((.+), (.+)\)$/.exec(value ?? '');
	const hex = (pair ? pair[mode === 'light' ? 1 : 2] : value)?.slice(1) ?? '';
	const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
	if (!/^[0-9a-f]{6}$/.test(full)) throw new Error(`--${name} is not a colour: ${value}`);
	return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

const mix = (a: Rgb, b: Rgb, share: number) =>
	a.map((value, i) => value * (1 - share) + b[i] * share) as Rgb;

/** https://www.w3.org/TR/WCAG22/#dfn-relative-luminance */
function luminance(rgb: Rgb): number {
	const [r, g, b] = rgb.map((value) => {
		const s = value / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	}) as Rgb;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: Rgb, b: Rgb): number {
	const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
	return (light + 0.05) / (dark + 0.05);
}

test('contrast is worked out as in WCAG', () => {
	expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21);
	expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2);
});

test.each(['light', 'dark'] as const)('text is readable in %s mode', (mode) => {
	const pairs = [
		...['bg', 'card', 'soft', 'field', 'quote'].map((name) => ['ink', name] as const),
		...['bg', 'card', 'soft', 'field'].map((name) => ['mute', name] as const),
		['on-ink', 'ink'],
		['on-accent', 'accent'],
		['on-toast', 'toast']
	] as const;
	for (const [text, back] of pairs) {
		const ratio = contrast(color(text, mode), color(back, mode));
		expect(ratio, `${text} on ${back}`).toBeGreaterThanOrEqual(4.5);
	}

	const ink = color('ink', mode);
	for (const [from, to] of [
		['sky-top', 'sky-middle'],
		['sky-middle', 'sky-bottom']
	] as const) {
		for (let share = 0; share <= 1; share += 0.05) {
			const sky = mix(color(from, mode), color(to, mode), share);
			expect(contrast(ink, sky), `ink between ${from} and ${to}`).toBeGreaterThanOrEqual(4.5);
		}
	}
	// The calendar tints a day with a third of its mood's colour.
	for (const mood of [1, 2, 3, 4, 5]) {
		const tint = mix(color('card', mode), color(`glass-${mood}`, mode), 0.35);
		expect(contrast(ink, tint), `ink on a day with mood ${mood}`).toBeGreaterThanOrEqual(4.5);
	}
	// The chosen mood is on a mix of the card and the accent.
	const chosen = mix(color('card', mode), color('accent', mode), 0.26);
	expect(contrast(ink, chosen), 'ink on the chosen mood').toBeGreaterThanOrEqual(4.5);
});
