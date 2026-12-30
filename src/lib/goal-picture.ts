/** The drawings of goals, worked out from the agreed mockup: an arch for steps and a road for an amount. */

/** Of one drawing. The ground is at y = 0, and the middle at x = 0. */
export const pictureSize = (wide: boolean) =>
	wide ? { width: 314, height: 206 } : { width: 120, height: 144 };

/** With more steps than this, the stones show the share. */
export const mostStones = 12;

const round = (value: number) => Math.round(value * 100) / 100;

/** The sizes of an arch: two radii, how high the pillars are, and the plates above and below them. */
const archSizes = (wide: boolean) =>
	wide
		? { outer: 84, inner: 52, rise: 64, plate: 5 }
		: { outer: 43, inner: 26, rise: 40, plate: 3 };

const box = (x: number, y: number, width: number, height: number) =>
	`M${x} ${y}h${width}v${height}h${-width}z`;

/** An arch on two pillars. Its stones are laid from both sides, so the last one is the keystone in the middle. */
export function drawArch(steps: number, wide: boolean) {
	const count = Math.min(steps, mostStones);
	const { outer, inner, rise, plate } = archSizes(wide);
	const thickness = outer - inner;

	/** Angles go from the left end of the arch, 0, to the right end. */
	const point = (radius: number, angle: number) =>
		`${round(-radius * Math.cos(angle))} ${round(-rise - radius * Math.sin(angle))}`;
	const stone = (from: number, to: number, isKeystone = false) => {
		// A fine line stays open between two stones.
		const [a, b] = [from + 0.012, to - 0.012];
		const [out, into] = isKeystone ? [outer * 1.1, inner - outer * 0.03] : [outer, inner];
		return {
			d:
				`M${point(into, a)}L${point(out, a)}A${outer} ${outer} 0 0 1 ${point(out, b)}` +
				`L${point(into, b)}A${inner} ${inner} 0 0 0 ${point(into, a)}z`,
			/** How much light it gets, from 0 to 1. It comes from the upper left. */
			light: round(0.55 + 0.45 * Math.max(0, Math.cos((from + to) / 2 - 0.9))),
			/** A crack from the outside to the inside, with a side branch. */
			crack: crack((from + to) / 2, (to - from) * 0.16),
			isKeystone
		};
	};
	const crack = (middle: number, bend: number) => {
		const at = (depth: number, angle: number) =>
			point(inner + thickness * depth, middle + bend * angle);
		return (
			`M${at(1.03, -0.4)}L${at(0.72, 1)}L${at(0.5, -0.7)}L${at(0.27, 0.8)}L${at(-0.03, -0.2)}` +
			`M${at(0.5, -0.7)}L${at(0.36, -2.3)}`
		);
	};

	const keystone = count === 1 ? 0.62 : 0.5;
	const side = (Math.PI - keystone) / 2;
	const left = Math.ceil((count - 1) / 2);
	const right = count - 1 - left;
	const pillars = [-outer, inner];
	return {
		/** In the order they're laid. */
		stones: [
			...Array.from({ length: count - 1 }, (_, i) => {
				const nth = Math.floor(i / 2);
				if (i % 2 === 0) return stone((nth * side) / left, ((nth + 1) * side) / left);
				return stone(Math.PI - ((nth + 1) * side) / right, Math.PI - (nth * side) / right);
			}),
			stone(side, side + keystone, true)
		],
		/** With one or two steps, a side without a step is there from the start. */
		sides: [...(left ? [] : [stone(0, side)]), ...(right ? [] : [stone(Math.PI - side, Math.PI)])],
		shafts: pillars.map((x) => box(x, -rise + plate, thickness, rise - plate * 2)),
		tops: pillars.map((x) => box(x - plate, -rise, thickness + plate * 2, plate)).join(''),
		feet: pillars.map((x) => box(x - plate, -plate, thickness + plate * 2, plate)).join('')
	};
}

/** What's left when an arch has fallen: two broken pillars, and a few of its stones on the ground. */
export function drawRuin(finished: number, wide: boolean) {
	const { outer, inner, rise, plate } = archSizes(wide);
	const width = outer - inner;
	const [stoneWidth, stoneHeight] = [width * 0.92, width * 0.62];
	/** Where the stones lie: sideways, on top of how many others, and how far they've turned. */
	const spots = [
		[-0.42, 0, -8],
		[0.36, 0, 14],
		[-0.02, 0, 4],
		[-0.2, 1, -17],
		[0.22, 1, 9],
		[0.02, 2, -6],
		[0.7, 0, -22]
	];
	const pillar = (x: number, top: number, broken: number[]) => {
		const [dx1, dy1, dx2, dy2, dx3, dy3] = broken.map((part, i) =>
			round(part * (i % 2 ? rise : width))
		);
		return `M${x} ${-plate}V${round(top * rise)}l${dx1} ${dy1} ${dx2} ${dy2} ${dx3} ${dy3}V${-plate}z`;
	};
	return {
		pillars: [
			pillar(-outer, -0.82, [0.3, -0.1, 0.25, 0.13, 0.45, -0.06]),
			pillar(inner, -0.5, [0.35, 0.1, 0.3, -0.2, 0.35, 0.06])
		],
		feet: [-outer, inner].map((x) => box(x - plate, -plate, width + plate * 2, plate)).join(''),
		stones: spots.slice(0, finished).map(([x, level, turn]) => ({
			x: round(x * inner * 1.5),
			y: round(-stoneHeight * (0.5 + level * 0.86)),
			turn
		})),
		stone: `M${round(-stoneWidth / 2)} ${round(stoneHeight / 2)}L${round(-stoneWidth * 0.4)} ${round(-stoneHeight / 2)}H${round(stoneWidth * 0.42)}L${round(stoneWidth / 2)} ${round(stoneHeight / 2)}z`
	};
}

type Point = [number, number];

/**
 * A winding road that leads up to a small temple, with a milestone for each part but the last. It's broken from `share` up to
 * `highest`, if there was more before.
 */
export function drawRoad(
	{ share, highest, pace }: { share: number; highest: number; pace: number | null },
	parts: number,
	wide: boolean
) {
	const [width, height, thickness] = wide ? [230, 203, 11] : [104, 139, 7];
	const at = ([x, y]: Point): Point => [x * width, -y * height];
	const bends = [
		[
			[-0.46, 0.03],
			[0.1, -0.02],
			[0.62, 0.1],
			[0.42, 0.3]
		],
		[
			[0.42, 0.3],
			[0.24, 0.47],
			[-0.5, 0.36],
			[-0.42, 0.56]
		],
		[
			[-0.42, 0.56],
			[-0.34, 0.74],
			[0.12, 0.62],
			[0.12, 0.8]
		]
	] as Point[][];
	const curves = bends.map((bend) => bend.map(at));
	const points = curves.flatMap((curve) =>
		Array.from({ length: 60 }, (_, i) => along(curve, i / 60))
	);
	points.push(curves[2][3]);

	/** How far each point is from the start of the road. */
	const lengths = [0];
	for (let i = 1; i < points.length; i++) {
		const [[x, y], [fromX, fromY]] = [points[i], points[i - 1]];
		lengths.push(lengths[i - 1] + Math.hypot(x - fromX, y - fromY));
	}
	const length = lengths.at(-1)!;
	/** A place on the road, and its direction. */
	const place = (distance: number) => {
		const next = Math.max(
			1,
			lengths.findIndex((to) => to >= distance - 1e-9)
		);
		const [[x, y], [toX, toY]] = [points[next - 1], points[next]];
		const step = lengths[next] - lengths[next - 1];
		const part = (distance - lengths[next - 1]) / step;
		return {
			x: round(x + (toX - x) * part),
			y: round(y + (toY - y) * part),
			across: [-(toY - y) / step, (toX - x) / step]
		};
	};

	const upTo = (part: number) => length * Math.min(1, Math.max(0, part));
	const paved = upTo(share);
	const lost = upTo(highest) - paved;
	/** A piece that's left, and a hole. */
	const [piece, hole] = wide ? [5, 6] : [3, 4];
	const pieces =
		lost < piece
			? `${round(lost)} 0 `
			: `${piece} ${hole} `.repeat(Math.max(1, Math.round(lost / (piece + hole))));
	const block = wide ? 9 : 6;
	const joints = Array.from({ length: Math.ceil(paved / block) - 1 }, (_, i) => {
		const { x, y, across } = place((i + 1) * block);
		const [dx, dy] = across.map((part) => (part * (thickness - 1)) / 2);
		return `M${round(x - dx)} ${round(y - dy)}L${round(x + dx)} ${round(y + dy)}`;
	});
	return {
		road: curves
			.map(
				([from, ...rest], i) =>
					`${i ? '' : `M${from.map(round).join(' ')}`}C${rest.map((to) => to.map(round).join(' ')).join(' ')}`
			)
			.join(''),
		thickness,
		length: round(length),
		paved: round(paved),
		joints: joints.join(''),
		/** For the dashes of the broken part, or null. */
		broken: round(lost) > 0 ? `0 ${round(paved)} ${pieces}0 ${round(length * 2)}` : null,
		/** From the back to the front, so a nearer one covers what's behind it. */
		marks: Array.from({ length: parts - 1 }, (_, i) => {
			const { x, y } = place((length * (i + 1)) / parts);
			return { x, y: round(y - thickness * 0.35), passed: share >= (i + 1) / parts - 1e-9 };
		}).sort((a, b) => a.y - b.y),
		temple: { x: round(curves[2][3][0]), y: round(curves[2][3][1] + thickness * 0.3) },
		flag: pace === null ? null : place(length * pace)
	};
}

/** A place on a Bézier curve, from 0 to 1. */
function along([a, b, c, d]: Point[], t: number): Point {
	const mix = (i: 0 | 1) =>
		a[i] * (1 - t) ** 3 + 3 * b[i] * t * (1 - t) ** 2 + 3 * c[i] * t ** 2 * (1 - t) + d[i] * t ** 3;
	return [mix(0), mix(1)];
}
