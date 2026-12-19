import { describe, expect, it } from 'vitest';
import {
	currentSizesFromForm,
	measurementsFromForm,
	profileIssuesToFields,
	unitFromForm
} from './form';

const form = (values: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return data;
};

describe('profile form', () => {
	it('reads each filled measurement, with the unit and date of the form', () => {
		expect(
			measurementsFromForm(
				form({ unit: 'in', measuredOn: '2026-12-01', m_waist: '40', m_hip: ' 52,5 ', m_bust: '' })
			)
		).toEqual({
			addMeasurements: [
				{ kind: 'waist', value: 40, unit: 'in', measuredOn: '2026-12-01' },
				{ kind: 'hip', value: 52.5, unit: 'in', measuredOn: '2026-12-01' }
			]
		});
	});

	it('leaves bad text as NaN for the schema to refuse', () => {
		const update = measurementsFromForm(form({ m_waist: 'forty' }));
		expect(update.addMeasurements?.[0].value).toBeNaN();
	});

	it('reads the current sizes that the form posts, and clears an empty one', () => {
		expect(
			currentSizesFromForm(form({ size_womens_plus_numeric: '22W', size_bra: '', other: 'x' }))
		).toEqual({ currentSizes: { womens_plus_numeric: '22W', bra: null } });
	});

	it('reads the unit', () => {
		expect(unitFromForm(form({ lengthUnit: 'cm' }))).toBe('cm');
		expect(unitFromForm(form({ lengthUnit: 'ft' }))).toBeNull();
	});

	it('maps issues to the form fields', () => {
		expect(
			profileIssuesToFields(
				[
					{ path: 'addMeasurements.1.value', message: 'Hip: enter 19.7 to 98.4 in' },
					{ path: 'addMeasurements.0.measuredOn', message: 'Not a real date' },
					{ path: 'currentSizes.bra', message: 'Choose a cup' },
					{ path: '', message: 'Oops' }
				],
				['waist', 'hip']
			)
		).toEqual({
			m_hip: 'Hip: enter 19.7 to 98.4 in',
			measuredOn: 'Not a real date',
			size_bra: 'Choose a cup',
			_form: 'Oops'
		});
	});
});
