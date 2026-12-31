import type { SubmitFunction } from '$app/forms';

/**
 * For `enhance`. SvelteKit moves the focus to the start of the page after saving, so someone who uses the keyboard would
 * have to go through all of it again. This leaves it where it was. If that's gone, it goes to what `otherwise` returns.
 * What's typed while the form is being saved stays too, so the form isn't emptied then.
 */
export const keepFocus =
	({
		reset,
		otherwise
	}: { reset?: boolean; otherwise?: () => HTMLElement | null } = {}): SubmitFunction =>
	({ formElement }) => {
		const sent = valuesOf(formElement);
		return async ({ update }) => {
			const focused = document.activeElement;
			await update({ reset: reset ?? valuesOf(formElement) === sent });
			if (!(focused instanceof HTMLElement) || document.activeElement !== document.body) return;
			(focused.isConnected ? focused : otherwise?.())?.focus({ preventScroll: true });
		};
	};

/** What the person can change. The id of the request changes by itself. */
const valuesOf = (form: HTMLFormElement) =>
	JSON.stringify([...new FormData(form)].filter(([name]) => name !== 'requestId'));
