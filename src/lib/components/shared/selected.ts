// The look of a selected choice: a chip, a toggle, a segment or a swatch. Selected is never solid
// primary (docs/ui.md). Use it on the item of a ToggleGroup or anything with data-state="on".

/** For a control that sets data-state="on" when it is selected (Toggle, ToggleGroup.Item). */
export const SELECTED =
	'data-[state=on]:border-ring data-[state=on]:bg-accent data-[state=on]:text-accent-foreground data-[state=on]:font-semibold';

/** For a control that sets aria-checked or aria-pressed (radio role, custom chips). */
export const SELECTED_ARIA =
	'aria-checked:border-ring aria-checked:bg-accent aria-checked:text-accent-foreground aria-checked:font-semibold aria-pressed:border-ring aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:font-semibold';
