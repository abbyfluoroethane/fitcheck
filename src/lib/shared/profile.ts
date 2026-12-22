// The profile: body measurements with their history, and the current size in each size system.
// One profile per user, private to them. Client and server. See issue 3.
//
// Measurements are stored in centimeters. The profile keeps the unit the user wants to see.
// There is no weight on purpose: it predicts fit worse than the measurements do.

import { z } from 'zod';
import { CURRENT_SIZE_SYSTEMS, type CurrentSizes } from './fit-status';
import type { SizeSystem } from './sizes';
import { locationIdSchema } from './locations';

export const MEASUREMENTS = ['height', 'bust', 'underbust', 'waist', 'hip', 'inseam'] as const;
export type MeasurementKind = (typeof MEASUREMENTS)[number];

export const MEASUREMENT_LABELS: Record<MeasurementKind, string> = {
	height: 'Height',
	bust: 'Bust',
	underbust: 'Underbust',
	waist: 'Waist',
	hip: 'Hip',
	inseam: 'Inseam'
};

/** The range of each measurement in cm, wide enough for any adult, to catch a typo. */
export const MEASUREMENT_RANGES_CM: Record<MeasurementKind, { min: number; max: number }> = {
	height: { min: 100, max: 250 },
	bust: { min: 50, max: 220 },
	underbust: { min: 40, max: 200 },
	waist: { min: 40, max: 220 },
	hip: { min: 50, max: 250 },
	inseam: { min: 40, max: 120 }
};

export const LENGTH_UNITS = ['cm', 'in'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];
export const DEFAULT_LENGTH_UNIT: LengthUnit = 'in';

export const LENGTH_UNIT_LABELS: Record<LengthUnit, string> = {
	cm: 'Centimeters',
	in: 'Inches'
};

const CM_PER_INCH = 2.54;

/** A length in cm, rounded to a tenth. */
export function toCm(value: number, unit: LengthUnit): number {
	const cm = unit === 'in' ? value * CM_PER_INCH : value;
	return Math.round(cm * 10) / 10;
}

/** A length from cm into a unit, rounded to a tenth. */
export function fromCm(cm: number, unit: LengthUnit): number {
	const value = unit === 'in' ? cm / CM_PER_INCH : cm;
	return Math.round(value * 10) / 10;
}

/** "84 cm", "33.1 in". */
export function formatLength(cm: number, unit: LengthUnit): string {
	return `${fromCm(cm, unit)} ${unit}`;
}

/** One measurement on one day. */
export interface Measurement {
	/** ULID. */
	id: string;
	kind: MeasurementKind;
	/** The length in cm. */
	valueCm: number;
	/** Date as YYYY-MM-DD. */
	measuredOn: string;
	/** ISO 8601 UTC datetime. */
	createdAt: string;
}

export interface CurrentSize {
	sizeSystem: SizeSystem;
	/** In the spelling of the system's list (normalizeSize). */
	size: string;
	/** ISO 8601 UTC datetime. */
	updatedAt: string;
}

export interface Profile {
	lengthUnit: LengthUnit;
	/** The latest measurement of each kind that has one, in MEASUREMENTS order. */
	latest: Measurement[];
	/** Every measurement, newest first: by date, then by the time it was added. */
	history: Measurement[];
	/** The current size of each system that has one, in SIZE_SYSTEMS order. */
	currentSizes: CurrentSize[];
	/**
	 * The location where the user is now (src/lib/shared/locations.ts). Null: everywhere, no
	 * location is current. Claude searches here first. The web closet does not filter by it.
	 */
	currentLocationId: string | null;
}

export const EMPTY_PROFILE: Profile = {
	lengthUnit: DEFAULT_LENGTH_UNIT,
	latest: [],
	history: [],
	currentSizes: [],
	currentLocationId: null
};

/** The current sizes of a profile as a map, for inferFitStatus. */
export function currentSizeMap(sizes: readonly CurrentSize[]): CurrentSizes {
	return Object.fromEntries(sizes.map((entry) => [entry.sizeSystem, entry.size]));
}

/** Newest first: by date, then by the time it was added, then by id. */
export function compareMeasurements(a: Measurement, b: Measurement): number {
	return (
		b.measuredOn.localeCompare(a.measuredOn) ||
		b.createdAt.localeCompare(a.createdAt) ||
		b.id.localeCompare(a.id)
	);
}

/** The latest measurement of each kind, in MEASUREMENTS order. */
export function latestMeasurements(history: readonly Measurement[]): Measurement[] {
	const sorted = [...history].sort(compareMeasurements);
	return MEASUREMENTS.flatMap((kind) => sorted.find((entry) => entry.kind === kind) ?? []);
}

// ---- zod schemas ----

const isoDate = z
	.string()
	.trim()
	.regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
	.refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), 'Not a real date');

export const lengthUnitSchema = z.enum(LENGTH_UNITS, { error: 'Choose cm or in' });

/** A new measurement. The unit defaults to the profile's unit. The date defaults to today. */
export const measurementInputSchema = z.object({
	kind: z.enum(MEASUREMENTS, { error: `Choose one of: ${MEASUREMENTS.join(', ')}` }),
	value: z.number({ error: 'Enter a number' }).positive('Enter a number above 0'),
	unit: lengthUnitSchema.optional(),
	measuredOn: isoDate.optional()
});
export type MeasurementInput = z.input<typeof measurementInputSchema>;

const CURRENT_SIZE_MESSAGE = `Choose one of: ${CURRENT_SIZE_SYSTEMS.join(', ')}`;

/**
 * Input for ProfileService.update. Every part is optional.
 * - currentSizes: a size for each system to set. Null or '' clears the system.
 * - currentLocationId: a location of the user that is not archived. Null or '' clears it
 *   (everywhere). Absent stays absent.
 */
export const profileUpdateSchema = z.object({
	lengthUnit: lengthUnitSchema.optional(),
	addMeasurements: z.array(measurementInputSchema).max(50).optional(),
	removeMeasurements: z.array(z.string().min(1)).max(200).optional(),
	currentSizes: z
		.partialRecord(
			z.enum(CURRENT_SIZE_SYSTEMS, { error: CURRENT_SIZE_MESSAGE }),
			z.union([z.string().trim().max(40), z.null()])
		)
		.optional(),
	currentLocationId: z
		.union([z.literal(''), z.null(), locationIdSchema])
		.optional()
		.transform((value) => (value === undefined ? undefined : value === '' ? null : value))
});
export type ProfileUpdate = z.input<typeof profileUpdateSchema>;

/** What ProfileService.update returns. */
export interface ProfileUpdateResult {
	profile: Profile;
	/** The count of variants whose inferred fit status changed. */
	refitted: number;
}
