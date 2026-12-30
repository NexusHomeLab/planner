/** The drawing of the temple on Today, worked out from the agreed mockup. Lengths are in the units of its `viewBox`. */

/** More habits than this don't fit in one row on a phone. */
export const mostPillars = 6;

/** How many of the pillar's stones are laid. Rounded down, but anything logged shows at least one. */
export function stonesLaid(share: number, stones: number): number {
	if (share <= 0) return 0;
	// The tiny amount makes up for the errors of dividing decimals.
	return Math.min(stones, Math.max(1, Math.floor(share * stones + 1e-9)));
}

const round = (value: number) => Math.round(value * 100) / 100;
/** A path from text and numbers, without endless decimals. */
const path = (parts: TemplateStringsArray, ...values: number[]) =>
	String.raw({ raw: parts }, ...values.map(round));
const box = (left: number, top: number, right: number, height: number) =>
	path`M${left} ${top}H${right}v${height}H${left}z`;

/** A star with `points` points, as in the middle of the roof. */
function star(x: number, y: number, size: number, points = 8): string {
	const corners = Array.from({ length: points * 2 }, (_, i) => {
		const angle = (Math.PI * i) / points;
		const length = i % 2 ? size * 0.24 : size;
		return path`${x + length * Math.sin(angle)} ${y - length * Math.cos(angle)}`;
	});
	return `M${corners.join('L')}z`;
}

export type Temple = ReturnType<typeof drawTemple>;

/** One pillar is drawn around x = 0, and used at each of the `pillars`. */
export function drawTemple(count: number, stones: number, wide: boolean) {
	const width = wide ? 944 : 360;
	/** With fewer than three pillars, the roof also rests on a wall at each end, as in small temples. */
	const walled = count < 3;
	const slot = Math.min(wide ? 176 : 120, width / Math.max(3, count));
	const span = slot * Math.max(3, count);
	const side = (width - slot * count) / 2;

	const pillar = wide ? 50 : Math.min(30, slot * 0.43);
	const shaft = wide ? 180 : 118;
	const flutes = wide ? 9 : 6;
	const capital = wide ? 20 : 13;
	const base = wide ? 13 : 8;

	// From the top of the roof down.
	const apex = wide ? 6 : 4;
	const rise = wide ? 66 : 32;
	const cornice = { y: apex + rise, height: wide ? 9 : 6 };
	const teeth = { y: cornice.y + cornice.height, height: wide ? 7 : 4 };
	const frieze = { y: teeth.y + teeth.height, height: wide ? 35 : 25 };
	const beam = { y: frieze.y + frieze.height, height: wide ? 12 : 7 };
	const capitalTop = beam.y + beam.height;
	const shaftTop = capitalTop + capital;
	const shaftBottom = shaftTop + shaft;
	const height = shaftBottom + base;

	const left = (width - span) / 2 + slot / 2 - pillar * 0.95 - (walled ? slot * 0.12 : 0);
	const right = width - left;
	const eaves = wide ? 17 : 8;
	const middle = width / 2;

	/** The x of a line on the round shaft, which gets thinner towards the top. `up` goes from 0 to 1. */
	const across = (angle: number, up: number) =>
		(pillar * (1 - 0.17 * up ** 1.7) * Math.sin(angle)) / 2;
	const edge = (angle: number, down = false) =>
		[0, 0.25, 0.5, 0.75, 1]
			.map((step) => (down ? 1 - step : step))
			.map((up) => path`${across(angle, up)} ${shaftBottom - shaft * up}`)
			.join('L');
	const flute = (i: number) => -Math.PI / 2 + (Math.PI * i) / flutes;

	const neck = across(Math.PI / 2, 1);
	const plate = pillar * 0.66;
	const top = {
		ring: box(-neck, shaftTop - capital * 0.2, neck, capital * 0.2),
		bowl:
			path`M${-neck} ${shaftTop - capital * 0.2}C${-neck} ${shaftTop - capital * 0.45} ${2 - plate} ${shaftTop - capital * 0.4} ${1 - plate} ${capitalTop + capital * 0.38}` +
			path`H${plate - 1}C${plate - 2} ${shaftTop - capital * 0.4} ${neck} ${shaftTop - capital * 0.45} ${neck} ${shaftTop - capital * 0.2}z`,
		plate: box(-plate, capitalTop, plate, capital * 0.38)
	};
	const half = pillar / 2;
	const foot =
		path`M${-half} ${shaftBottom}H${half}q${base * 0.5} ${base * 0.28} 0 ${base * 0.55}H${-half}q${-base * 0.5} ${-base * 0.28} 0 ${-base * 0.55}z` +
		box(-half - base * 0.4, shaftBottom + base * 0.55, half + base * 0.4, base * 0.45);

	const gable = (inset: number) =>
		path`M${left - eaves + inset * 5.2} ${cornice.y - inset * 0.45}L${middle} ${apex + inset}L${right + eaves - inset * 5.2} ${cornice.y - inset * 0.45}z`;
	const step = wide ? 9 : 6;
	let row = '';
	for (let x = left + 2; x < right - step * 0.5; x += step) {
		row += box(x, teeth.y, x + step * 0.55, teeth.height);
	}
	const wall = pillar * 0.8;
	const walls = walled
		? [left, right - wall]
				.map(
					(x) =>
						box(x - 3, capitalTop, x + wall + 3, capital * 0.5) +
						box(x, capitalTop + capital * 0.5, x + wall, height - capitalTop - capital * 0.5)
				)
				.join('')
		: '';

	return {
		width,
		height,
		side: round(side),
		slot: round(slot),
		pillars: Array.from({ length: count }, (_, i) => round(side + slot * (i + 0.5))),
		/** Strips of the shaft, each with how much light it gets, from 0 to 1. The light comes from the upper left. */
		strips: Array.from({ length: flutes * 2 }, (_, i) => {
			const [from, to] = [flute(i / 2), flute((i + 1) / 2)];
			const facing = (from + to) / 2 + (i % 2 ? -0.5 : 0.5);
			return {
				d: `M${edge(from)}L${edge(to, true)}z`,
				light: round(Math.max(0, Math.cos(facing + 0.62)) * 0.86 + 0.14)
			};
		}),
		/** From the bottom up. */
		stones: Array.from({ length: stones }, (_, i) => ({
			y: round(shaftBottom - (shaft * (i + 1)) / stones),
			height: round(shaft / stones)
		})),
		lines: Array.from({ length: flutes + 1 }, (_, i) => `M${edge(flute(i))}`).join(''),
		half,
		foot,
		top,
		gable: gable(0),
		inner: gable(wide ? 11 : 6),
		cornice: box(left - eaves, cornice.y, right + eaves, cornice.height),
		behindTeeth: box(left, teeth.y, right, teeth.height),
		teeth: row,
		frieze: box(left, frieze.y, right, frieze.height),
		beam: box(left, beam.y, right, beam.height),
		walls,
		star: star(middle, cornice.y - rise * 0.36, wide ? 12 : 6),
		motto: {
			x: middle,
			y: frieze.y + frieze.height / 2,
			length: Math.min((right - left) * 0.86, wide ? 470 : 300),
			size: wide ? 25 : 15.5
		},
		sky: sky(width, wide ? 70 : 20, (x) => {
			const slope = Math.min(1, Math.abs(x - middle) / (span / 2));
			return { top: wide ? 16 : -rise / 4, bottom: apex + rise * slope - (wide ? 10 : 6) };
		})
	};
}

/** Small stars above the roof, always in the same places. */
function sky(width: number, count: number, room: (x: number) => { top: number; bottom: number }) {
	let seed = 7;
	const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	return Array.from({ length: count }, () => {
		const x = next() * width;
		const { top, bottom } = room(x);
		return { x: round(x), y: round(top + next() * 60), bottom, r: round(0.5 + next() * 0.8) };
	}).filter(({ y, bottom }) => y < bottom);
}
