/** The view follows today unless a past day was explicitly opened. The logged day is sent in the form. */
export function dayAction(action: string, viewDay?: string): string {
	return `?/${action}${viewDay ? `&day=${viewDay}` : ''}`;
}
