// The form logic of the profile screen. Plain functions, no SvelteKit. Client and server.

import { CURRENT_SIZE_SYSTEMS } from '../shared/fit-status';
import {
	LENGTH_UNITS,
	MEASUREMENTS,
	type LengthUnit,
	type MeasurementInput,
	type ProfileUpdate
} from '../shared/profile';
import type { SizeSystem } from '../shared/sizes';

/** The form field of a measurement: `m_waist`. */
export const measurementField = (kind: MeasurementInput['kind']) => `m_${kind}`;

/** The form field of a current size: `size_womens`. */
export const sizeField = (system: SizeSystem) => `size_${system}`;

const text = (data: FormData, name: string): string => {
	const value = data.get(name);
	return typeof value === 'string' ? value.trim() : '';
};

/**
 * The new measurements of the form: one for each field with a number, on the date of the form,
 * in the unit of the form. A field with text that is not a number gives NaN, for the schema to
 * refuse with a message.
 */
export function measurementsFromForm(data: FormData): ProfileUpdate {
	const unitText = text(data, 'unit');
	const unit = LENGTH_UNITS.find((each) => each === unitText);
	const measuredOn = text(data, 'measuredOn') || undefined;
	const add: MeasurementInput[] = [];
	for (const kind of MEASUREMENTS) {
		const raw = text(data, measurementField(kind)).replace(',', '.');
		if (raw === '') continue;
		add.push({ kind, value: Number(raw), unit, measuredOn });
	}
	return { addMeasurements: add };
}

/** The current sizes of the form. An empty field clears its system. A field not posted stays. */
export function currentSizesFromForm(data: FormData): ProfileUpdate {
	const sizes: Partial<Record<(typeof CURRENT_SIZE_SYSTEMS)[number], string | null>> = {};
	for (const system of CURRENT_SIZE_SYSTEMS) {
		const name = sizeField(system);
		if (!data.has(name)) continue;
		sizes[system] = text(data, name) || null;
	}
	return { currentSizes: sizes };
}

/** The unit of the form, or null when it is not cm or in. */
export function unitFromForm(data: FormData): LengthUnit | null {
	const value = text(data, 'lengthUnit');
	return LENGTH_UNITS.find((unit) => unit === value) ?? null;
}

/**
 * The issues of a refused save, by form field. `addMeasurements.2.value` names the third filled
 * field of the form, so `kinds` gives the kind of each entry that was sent.
 */
export function profileIssuesToFields(
	issues: readonly { path: string; message: string }[],
	kinds: readonly string[] = []
): Record<string, string> {
	const out: Record<string, string> = {};
	for (const issue of issues) {
		const parts = issue.path.split('.');
		let field = '_form';
		if (parts[0] === 'addMeasurements' && parts[1] !== undefined) {
			const kind = kinds[Number(parts[1])];
			if (parts[2] === 'measuredOn') field = 'measuredOn';
			else if (kind) field = `m_${kind}`;
		} else if (parts[0] === 'currentSizes' && parts[1]) field = `size_${parts[1]}`;
		else if (parts[0] === 'lengthUnit') field = 'lengthUnit';
		if (!(field in out)) out[field] = issue.message;
	}
	return out;
}
