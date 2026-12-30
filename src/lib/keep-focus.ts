import type { SubmitFunction } from '$app/forms';

/**
 * For `enhance`. SvelteKit moves the focus to the start of the page after saving, so someone who uses the keyboard would
 * have to go through all of it again. This leaves it where it was. If that's gone, it goes to what `otherwise` returns.
 */
export const keepFocus =
	({
		reset,
		otherwise
	}: { reset?: boolean; otherwise?: () => HTMLElement | null } = {}): SubmitFunction =>
	() =>
	async ({ update }) => {
		const focused = document.activeElement;
		await update({ reset });
		if (!(focused instanceof HTMLElement) || document.activeElement !== document.body) return;
		(focused.isConnected ? focused : otherwise?.())?.focus({ preventScroll: true });
	};
