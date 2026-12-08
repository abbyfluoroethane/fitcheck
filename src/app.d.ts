import type { SessionUser } from '#lib/server/auth.ts';
import type { Crumb } from '#lib/shell/nav.ts';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The signed-in user. Null on public paths (see src/hooks.server.ts). */
			user: SessionUser | null;
			/** True when setup is complete (see src/lib/server/setup.ts). */
			setupComplete: boolean;
			/** True on a /setup page that the visitor may not open yet: it shows where the link is. */
			setupLocked: boolean;
		}
		interface PageData {
			/** The name of the screen, for the browser tab. See PageMeta in src/lib/shell/nav.ts. */
			title?: string;
			/** The breadcrumb of the screen, for the header of the app shell. */
			crumbs?: Crumb[];
		}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
