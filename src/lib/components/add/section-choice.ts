// The section choice of the quick add form. Plain functions, client safe.

import { OTHER_SECTION } from '../../item-form/form';

export interface SectionChoice {
	/** The chosen toggle: a section name, OTHER_SECTION or ''. */
	choice: string;
	/** The text of the "Other" field. */
	other: string;
}

/**
 * The start choice for a section from the address or from a failed post. A section that is not in
 * the list of the category goes in the "Other" text field.
 */
export function startSectionChoice(section: string, sections: readonly string[]): SectionChoice {
	if (section === '') return { choice: '', other: '' };
	if (section === OTHER_SECTION) return { choice: OTHER_SECTION, other: '' };
	if (sections.includes(section)) return { choice: section, other: '' };
	return { choice: OTHER_SECTION, other: section };
}
