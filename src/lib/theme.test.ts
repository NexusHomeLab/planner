import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { scoreSets } from './scores.ts';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

type Rgb = [number, number, number];

/** The variable's colour in one mode, as red, green and blue from 0 to 255. */
function color(name: string, mode: 'light' | 'dark', from = css): Rgb {
	const value = new RegExp(`--${name}: (.+);`).exec(from)?.[1];
	const pair = /^light-dark\((.+), (.+)\)$/.exec(value ?? '');
	const hex = (pair ? pair[mode === 'light' ? 1 : 2] : value)?.slice(1) ?? '';
	const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
	if (!/^[0-9a-f]{6}$/.test(full)) throw new Error(`--${name} is not a colour: ${value}`);
	return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
}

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

test.each(['light', 'dark'] as const)('text and controls can be seen in %s mode', (mode) => {
	const tags = Array.from({ length: 5 }, (_, i) => `tag-${i + 1}`);
	const pages = ['bg', 'card', 'soft', 'field'];
	const header = ['porphyry-top', 'porphyry', 'porphyry-bottom'];
	const text = [
		...[...pages, 'good-soft', ...tags].map((back) => ['ink', back]),
		...pages.map((back) => ['mute', back]),
		...['bg', 'card'].flatMap((back) => ['good', 'over', 'accent'].map((name) => [name, back])),
		...header.flatMap((back) => ['marble', 'marble-mute', 'bronze'].map((name) => [name, back])),
		['on-accent', 'accent'],
		['on-bronze', 'bronze']
	];
	const shapes = [
		...['bg', 'card'].flatMap((back) => ['edge', 'bar'].map((name) => [name, back])),
		['edge', 'field']
	];
	for (const [pairs, least] of [
		[text, 4.5],
		[shapes, 3]
	] as const) {
		for (const [name, back] of pairs) {
			const ratio = contrast(color(name, mode), color(back, mode));
			expect(ratio, `${name} on ${back}`).toBeGreaterThanOrEqual(least);
		}
	}
});

const scores = Array.from({ length: 10 }, (_, i) => i + 1);
/** The rules of one set. */
const rulesOf = (set: string) => css.split(`[data-scores='${set}'] {`)[1].split('}')[0];

test.each(Object.keys(scoreSets))('every score of the set %s can be read, in both modes', (set) => {
	const rules = rulesOf(set);
	for (const mode of ['light', 'dark'] as const) {
		for (const score of scores) {
			const [text, back] = [`on-score-${score}`, `score-${score}`].map((name) =>
				color(name, mode, rules)
			);
			expect(contrast(text, back), `${score} in ${mode}`).toBeGreaterThanOrEqual(4.5);
		}
	}
});

test.each(['blue', 'porphyry'])('the scores of the set %s also differ without colours', (set) => {
	const shades = scores.map((score) => luminance(color(`score-${score}`, 'light', rulesOf(set))));
	const sorted = shades.toSorted((a, b) => a - b);
	expect(shades).toEqual(set === 'blue' ? sorted : sorted.toReversed());
	expect(new Set(shades).size).toBe(10);
});
