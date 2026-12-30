/**
 * The time zones to choose from, such as `Europe/Paris`, sorted by name. `current` is one of them even if it was set
 * from the command line under a name that isn't on the list.
 */
export function timeZones(current: string): string[] {
	return [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', current])].sort();
}
