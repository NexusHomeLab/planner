import type { KeyUse } from '#lib/server/db/api-key.ts';
import type { User } from '#lib/server/db/user.ts';
import type { Theme } from '#lib/theme.ts';

// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The signed-in person. Every page except login has one, and the API never does. */
			user?: User;
			/** Whose access key came with a request to the API or MCP, and what it may do. */
			key?: KeyUse;
			theme: Theme;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
