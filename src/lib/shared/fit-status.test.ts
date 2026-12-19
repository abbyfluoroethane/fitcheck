import { describe, expect, it } from 'vitest';
import {
	compareToCurrent,
	findFitStatus,
	fitStatusText,
	inferFitStatus,
	readFitStatusFilter,
	resolveFitStatus
} from './fit-status';
import { fromCm, latestMeasurements, toCm, type Measurement } from './profile';
import type { SizeFields, SizeSystem } from './sizes';

const size = (sizeSystem: SizeSystem, value: string | null): SizeFields => ({
	sizeSystem,
	size: value,
	sizeWidth: null
});

describe('compareToCurrent', () => {
	it.each([
		['womens_plus_numeric', '20W', '22W', -1],
		['womens_plus_numeric', '22W', '22W', 0],
		['womens_plus_numeric', '24W', '22W', 1],
		['womens', 'XL', '2XL', -1],
		['womens_plus', '3X', '3X', 0],
		['womens_numeric', '00', '0', -1],
		['womens_shoe', '9.5', '9', 1],
		// The waist counts, the inseam does not.
		['waist', '32x30', '32x32', 0],
		['waist', '34', '32x30', 1],
		// A bra: band and cup the same way, or one of them the same.
		['bra', '38DD', '38DD', 0],
		['bra', '38D', '38DD', -1],
		['bra', '40DD', '38DD', 1],
		['bra', '40DDD', '38DD', 1],
		// A sister size: band and cup go opposite ways, so no answer.
		['bra', '40D', '38DD', null]
	] as const)('%s %s against %s is %s', (system, value, current, expected) => {
		expect(compareToCurrent(size(system, value), current, system)).toBe(expected);
	});

	it('gives no answer across systems or for a size not in the list', () => {
		expect(compareToCurrent(size('womens', 'XL'), 'XL', 'unisex')).toBeNull();
		expect(compareToCurrent(size('womens', 'XXXXXL'), 'XL', 'womens')).toBeNull();
		expect(compareToCurrent(size('womens', null), 'XL', 'womens')).toBeNull();
	});
});

describe('inferFitStatus', () => {
	const current = { womens_plus_numeric: '22W', womens_plus: '3X' };

	it('reads smaller as too small, the same as fits, bigger as too big', () => {
		expect(inferFitStatus(size('womens_plus_numeric', '20W'), current)).toBe('too_small');
		expect(inferFitStatus(size('womens_plus_numeric', '22W'), current)).toBe('fits');
		expect(inferFitStatus(size('womens_plus_numeric', '26W'), current)).toBe('too_big');
	});

	it('stays unknown in a system with no current size, and with no size', () => {
		expect(inferFitStatus(size('womens', '2XL'), current)).toBeNull();
		expect(inferFitStatus({ sizeSystem: null, size: null, sizeWidth: null }, current)).toBeNull();
		expect(inferFitStatus(size('one_size', null), current)).toBeNull();
	});
});

describe('resolveFitStatus', () => {
	const current = { womens_plus_numeric: '22W' };
	const skirt = size('womens_plus_numeric', '22W');

	it('infers when there is no manual value', () => {
		expect(resolveFitStatus(undefined, skirt, current)).toEqual({
			fitStatus: 'fits',
			fitStatusSource: 'inferred'
		});
		expect(resolveFitStatus(undefined, skirt, {})).toEqual({
			fitStatus: null,
			fitStatusSource: null
		});
	});

	it('keeps a manual value when the write does not set one', () => {
		const manual = { fitStatus: 'snug' as const, fitStatusSource: 'manual' as const };
		expect(resolveFitStatus(undefined, skirt, current, manual)).toEqual(manual);
	});

	it('sets a manual value, also the same one that inference gives', () => {
		expect(resolveFitStatus('fits', skirt, current)).toEqual({
			fitStatus: 'fits',
			fitStatusSource: 'manual'
		});
	});

	it('goes back to inference when the write clears the manual value', () => {
		const manual = { fitStatus: 'too_small' as const, fitStatusSource: 'manual' as const };
		expect(resolveFitStatus(null, skirt, current, manual)).toEqual({
			fitStatus: 'fits',
			fitStatusSource: 'inferred'
		});
	});
});

describe('findFitStatus and readFitStatusFilter', () => {
	it('reads keys and labels', () => {
		expect(findFitStatus('Too small')).toBe('too_small');
		expect(findFitStatus('too-big')).toBe('too_big');
		expect(findFitStatus('fit')).toBe('fits');
		expect(findFitStatus('tight')).toBeNull();
	});

	it('expands the shortcuts', () => {
		expect(readFitStatusFilter(['wearable'])).toEqual({
			statuses: ['snug', 'fits', 'loose'],
			unknown: false
		});
		expect(readFitStatusFilter(['outgrown', 'unknown'])).toEqual({
			statuses: ['too_small', 'too_big'],
			unknown: true
		});
		expect(readFitStatusFilter(['too_big', 'Snug'])).toEqual({
			statuses: ['snug', 'too_big'],
			unknown: false
		});
		expect(readFitStatusFilter(['banana'])).toBeNull();
	});

	it('marks an inferred value in its text', () => {
		expect(fitStatusText({ fitStatus: 'fits', fitStatusSource: 'inferred' })).toBe(
			'Fits (inferred)'
		);
		expect(fitStatusText({ fitStatus: 'snug', fitStatusSource: 'manual' })).toBe('Snug');
		expect(fitStatusText({ fitStatus: null, fitStatusSource: null })).toBeNull();
	});
});

describe('lengths and measurements', () => {
	it('stores cm and shows either unit, to a tenth', () => {
		expect(toCm(33, 'in')).toBe(83.8);
		expect(toCm(84, 'cm')).toBe(84);
		expect(fromCm(83.8, 'in')).toBe(33);
		expect(fromCm(83.8, 'cm')).toBe(83.8);
	});

	it('picks the latest of each kind, by date and then by the time it was added', () => {
		const entry = (
			id: string,
			kind: Measurement['kind'],
			measuredOn: string,
			createdAt: string
		) => ({
			id,
			kind,
			valueCm: 80,
			measuredOn,
			createdAt
		});
		const latest = latestMeasurements([
			entry('a', 'waist', '2026-09-01', '2026-09-01T00:00:00Z'),
			entry('b', 'waist', '2026-12-01', '2026-12-01T00:00:00Z'),
			// Added later, but measured earlier.
			entry('c', 'waist', '2026-10-01', '2026-12-02T00:00:00Z'),
			entry('d', 'height', '2026-01-01', '2026-01-01T00:00:00Z')
		]);
		expect(latest.map((m) => m.id)).toEqual(['d', 'b']);
	});
});
