import type { SubmitFunction } from '$app/forms';

/**
 * For `enhance`. SvelteKit moves the focus to the start of the page after saving, so someone who uses the keyboard would
 * have to go through all of it again. This leaves it where it was, if that's still there.
 */
export const keepFocus =
	(options?: { reset?: boolean }): SubmitFunction =>
	() =>
	async ({ update }) => {
		const focused = document.activeElement;
		await update(options);
		if (focused instanceof HTMLElement && document.activeElement === document.body) {
			focused.focus({ preventScroll: true });
		}
	};
