// The wear state of a variant: clean or dirty. Client and server.
// A dirty item stays in its location. The owner wore it, so Claude does not put it in an outfit
// unless the user asks. The laundry screen lists the dirty items and marks them clean.

export const WEAR_STATES = ['clean', 'dirty'] as const;
export type Wear = (typeof WEAR_STATES)[number];

export const DEFAULT_WEAR: Wear = 'clean';

export const WEAR_LABELS: Record<Wear, string> = {
	clean: 'Clean',
	dirty: 'Dirty'
};

/** The Badge variant of each wear state. The item card shows no badge for clean. */
export const WEAR_BADGE_VARIANT = {
	clean: 'outline',
	dirty: 'destructive'
} as const satisfies Record<Wear, 'default' | 'secondary' | 'outline' | 'destructive'>;

/**
 * Other words for a wear state, in lowercase. "worn" was a state of its own once. It still works
 * as an input, because a person says "I wore that".
 */
const WEAR_WORDS: Record<string, Wear> = { worn: 'dirty' };

/** True when marking an item with this state sets its last worn date (dirty). */
export function setsLastWorn(wear: Wear): boolean {
	return wear === 'dirty';
}

/**
 * The wear state of a value, a label or another word for one ("worn" is dirty), ignoring case.
 * Undefined when it names none.
 */
export function findWear(text: string): Wear | undefined {
	const wanted = text.trim().toLowerCase();
	return (
		WEAR_STATES.find((wear) => wear === wanted || WEAR_LABELS[wear].toLowerCase() === wanted) ??
		WEAR_WORDS[wanted]
	);
}
