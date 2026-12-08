import { describe, expect, it } from 'vitest';
import { OTHER_SECTION } from '../../item-form/form';
import { startSectionChoice } from './section-choice';

const sections = ['Jeans', 'Shorts'];

describe('startSectionChoice', () => {
	it('keeps a section that is in the list', () => {
		expect(startSectionChoice('Jeans', sections)).toEqual({ choice: 'Jeans', other: '' });
	});
	it('moves an unknown section to the other field', () => {
		expect(startSectionChoice('Culottes', sections)).toEqual({
			choice: OTHER_SECTION,
			other: 'Culottes'
		});
	});
	it('gives an empty choice for an empty section', () => {
		expect(startSectionChoice('', sections)).toEqual({ choice: '', other: '' });
	});
});
