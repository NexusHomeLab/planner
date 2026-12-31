import type { SubmitFunction } from '$app/forms';

/** For `enhance`, on a form whose answer is only shown once. A second tap would replace it with the answer to a repeat. */
export function oneAtATime(): SubmitFunction {
	let isBusy = false;
	return ({ cancel }) => {
		if (isBusy) return cancel();
		isBusy = true;
		return async ({ update }) => {
			try {
				await update();
			} finally {
				isBusy = false;
			}
		};
	};
}
