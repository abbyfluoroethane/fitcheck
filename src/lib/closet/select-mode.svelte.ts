// The state of select mode, for the closet and the laundry screen: on or off, and the selected
// item ids. Only the ids that the screen shows count, so a filter change or a reload drops the
// rest. The rules are the plain functions of select.ts. A change makes a new selection and never
// edits the old one, so a plain Set in a $state rune is enough.

import { isSelected, keepShown, selectionOf, toggleCard, type Selection } from './select';

export class SelectMode {
	/** True while select mode is on. */
	active = $state(false);
	#picked = $state.raw<Selection>(selectionOf());
	readonly #shown: () => readonly string[];

	/** `shown` gives the item ids that the screen shows now. */
	constructor(shown: () => readonly string[]) {
		this.#shown = shown;
	}

	/** The selected ids that the screen still shows. */
	get ids(): string[] {
		return [...keepShown(this.#picked, this.#shown())];
	}

	/** True when every shown item is selected. */
	get all(): boolean {
		return isSelected(selectionOf(this.ids), this.#shown());
	}

	/** True when select mode is on and every id of the card is selected. */
	has(ids: readonly string[]): boolean {
		return this.active && isSelected(this.#picked, ids);
	}

	/** Selects the ids of a card, or removes them when all are selected. */
	toggle(ids: readonly string[]): void {
		this.#picked = toggleCard(this.#picked, ids);
	}

	/** Selects every shown item, or none when all are selected. */
	toggleAll(): void {
		this.#picked = selectionOf(this.all ? [] : this.#shown());
	}

	start(): void {
		this.#picked = selectionOf();
		this.active = true;
	}

	stop(): void {
		this.active = false;
		this.#picked = selectionOf();
	}
}
