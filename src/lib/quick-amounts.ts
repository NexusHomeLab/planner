/** One or two round amounts worth a button of their own: about a twentieth of the target, and twice that. */
export function quickAmounts(target: number): number[] {
	if (target <= 9) return target < 1 ? [] : [1];
	const ideal = target / 20;
	const power = 10 ** Math.floor(Math.log10(ideal));
	const round = [1, 2, 5, 10].map((digit) => digit * power).find((amount) => amount >= ideal * 0.8);
	const amount = Math.max(1, round ?? power);
	return [amount, amount * 2];
}
