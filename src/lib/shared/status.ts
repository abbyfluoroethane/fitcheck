// How each status looks. The status names and labels are in ./types.ts. Client and server.

import type { Status } from './types';

/** The Badge variant of each status (src/lib/components/ui/badge). */
export const STATUS_BADGE_VARIANT = {
	love: 'default',
	ok: 'secondary',
	rarely: 'outline',
	donate: 'destructive'
} as const satisfies Record<Status, 'default' | 'secondary' | 'outline' | 'destructive'>;

/** Short labels for tight places, such as the status toggle on a phone. */
export const STATUS_SHORT_LABELS: Record<Status, string> = {
	love: 'Love',
	ok: 'OK',
	rarely: 'Rarely',
	donate: 'Donate'
};

/** The statuses that the overview lists under "needs attention". */
export const ATTENTION_STATUSES: readonly Status[] = ['donate', 'rarely'];
