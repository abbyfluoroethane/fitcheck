// The wear state of a variant: clean, worn (can be worn again) or dirty. Client and server.
// A dirty item stays in its location. It is not ready to wear, so Claude does not suggest it.

export const WEAR_STATES = ['clean', 'worn', 'dirty'] as const;
export type Wear = (typeof WEAR_STATES)[number];

export const DEFAULT_WEAR: Wear = 'clean';

export const WEAR_LABELS: Record<Wear, string> = {
	clean: 'Clean',
	worn: 'Worn',
	dirty: 'Dirty'
};

/** Short labels for tight places, such as a badge on a card. */
export const WEAR_SHORT_LABELS: Record<Wear, string> = {
	clean: 'Clean',
	worn: 'Worn',
	dirty: 'Dirty'
};

/** The Badge variant of each wear state. The item card shows no badge for clean. */
export const WEAR_BADGE_VARIANT = {
	clean: 'outline',
	worn: 'secondary',
	dirty: 'destructive'
} as const satisfies Record<Wear, 'default' | 'secondary' | 'outline' | 'destructive'>;

/** True when marking an item with this state sets its last worn date (worn and dirty). */
export function setsLastWorn(wear: Wear): boolean {
	return wear !== 'clean';
}

/** The wear state of a value or a label, ignoring case. Undefined when it names none. */
export function findWear(text: string): Wear | undefined {
	const wanted = text.trim().toLowerCase();
	return WEAR_STATES.find((wear) => wear === wanted || WEAR_LABELS[wear].toLowerCase() === wanted);
}
