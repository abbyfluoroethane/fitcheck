// The classes that the item forms share: the add form, the edit form and their pickers. Each is a
// full class string, so Tailwind finds it. The rules are in docs/ui.md, Rules > Look.

import { SELECTED } from '../components/shared/selected';

/** A chip of a wrapping row (5 to 8 options). 44 px on a phone, 36 px from md. */
export const CHIP = `h-11 min-w-11 px-2.5 text-sm md:h-9 md:min-w-9 ${SELECTED}`;

/** The row of chips: the ToggleGroup root. text-foreground keeps an invalid field's red off. */
export const CHIP_ROW = 'flex w-full flex-wrap justify-start gap-1.5 text-foreground';

/** One segment of an equal-width row (2 to 4 options). */
export const SEGMENT = `h-11 w-full min-w-0 px-1 text-sm md:h-9 ${SELECTED}`;

const COLUMNS: Record<number, string> = {
	1: 'grid-cols-1',
	2: 'grid-cols-2',
	3: 'grid-cols-3',
	4: 'grid-cols-4',
	5: 'grid-cols-5'
};

/** The equal-width row of `count` segments: the ToggleGroup root. */
export function segmentRow(count: number): string {
	return `grid w-full gap-1.5 text-foreground ${COLUMNS[count] ?? 'grid-cols-4'}`;
}

/**
 * On a Field.Field: an invalid field keeps its control in the normal color. The red is only on
 * the label (INVALID_LABEL) and the message (Field.Error).
 */
export const FIELD = 'data-[invalid=true]:text-foreground';

/** On a Field.Label: red when its field is invalid. */
export const INVALID_LABEL = 'group-data-[invalid=true]/field:text-destructive';

/**
 * On a form: text controls are 44 px and 16 px text on a phone (no iOS zoom on focus), and the
 * size of the theme from md.
 */
export const TOUCH_CONTROLS = [
	'[&_select]:h-11 [&_select]:text-base md:[&_select]:h-9 md:[&_select]:text-sm',
	'[&_[data-slot=input]]:h-11 [&_[data-slot=input]]:text-base md:[&_[data-slot=input]]:h-9 md:[&_[data-slot=input]]:text-sm',
	'[&_[data-slot=input-group]]:h-11 md:[&_[data-slot=input-group]]:h-9 [&_[data-slot=input-group-control]]:text-base md:[&_[data-slot=input-group-control]]:text-sm',
	'[&_textarea]:text-base md:[&_textarea]:text-sm',
	'[&_[role=combobox]]:h-11 [&_[role=combobox]]:text-base md:[&_[role=combobox]]:h-9 md:[&_[role=combobox]]:text-sm'
].join(' ');

/** A group label in a form: the small caps line over some fields. */
export const GROUP_LABEL = 'text-xs font-medium tracking-wide text-muted-foreground uppercase';
