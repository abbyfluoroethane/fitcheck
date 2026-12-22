// The contract tests of the profile service and of the fit status of the item service. Every
// implementation must pass them: the fake (fakes.test.ts) and the real services (profile.test.ts).
//
// The tests use only the ProfileService and ItemService interfaces.

import { beforeEach, describe, expect, it } from 'vitest';
import { ValidationError } from '../errors';
import type { ItemService } from '../items';
import type { ProfileService } from '../profile';

export interface ProfileServices {
	items: ItemService;
	profile: ProfileService;
}

export function describeProfileServiceContract(
	name: string,
	makeServices: () => ProfileServices
): void {
	describe(`ProfileService contract: ${name}`, () => {
		let items: ItemService;
		let profile: ProfileService;
		beforeEach(() => {
			({ items, profile } = makeServices());
		});

		const skirt = (size: string, extra: Record<string, unknown> = {}) =>
			items.create({
				category: 'dresses_skirts',
				section: 'Skirts',
				name: `Skirt ${size}`,
				sizeSystem: 'womens_plus_numeric',
				size,
				...extra
			});

		describe('measurements and unit', () => {
			it('starts empty, in inches', async () => {
				expect(await profile.get()).toEqual({
					lengthUnit: 'in',
					latest: [],
					history: [],
					currentSizes: [],
					currentLocationId: null
				});
			});

			it('stores cm, keeps the history, and gives the latest of each kind', async () => {
				await profile.update({
					addMeasurements: [
						{ kind: 'waist', value: 40, measuredOn: '2026-09-01' },
						{ kind: 'hip', value: 120, unit: 'cm', measuredOn: '2026-08-01' }
					]
				});
				const { profile: after } = await profile.update({
					addMeasurements: [{ kind: 'waist', value: 38, measuredOn: '2026-12-01' }]
				});
				expect(after.history.map((m) => [m.kind, m.valueCm, m.measuredOn])).toEqual([
					['waist', 96.5, '2026-12-01'],
					['waist', 101.6, '2026-09-01'],
					['hip', 120, '2026-08-01']
				]);
				expect(after.latest.map((m) => [m.kind, m.valueCm])).toEqual([
					['waist', 96.5],
					['hip', 120]
				]);
			});

			it('takes the date of today when none is given', async () => {
				const { profile: after } = await profile.update({
					addMeasurements: [{ kind: 'height', value: 170, unit: 'cm' }]
				});
				expect(after.latest[0].measuredOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
			});

			it('changes the unit, and reads new values in it', async () => {
				const { profile: after } = await profile.update({
					lengthUnit: 'cm',
					addMeasurements: [{ kind: 'bust', value: 120 }]
				});
				expect(after.lengthUnit).toBe('cm');
				expect(after.latest[0].valueCm).toBe(120);
			});

			it('removes a measurement', async () => {
				const { profile: one } = await profile.update({
					addMeasurements: [{ kind: 'waist', value: 40 }]
				});
				const { profile: none } = await profile.update({
					removeMeasurements: [one.history[0].id]
				});
				expect(none.history).toEqual([]);
				await expect(profile.update({ removeMeasurements: ['nope'] })).rejects.toBeInstanceOf(
					ValidationError
				);
			});

			it('refuses a value out of range and changes nothing', async () => {
				await expect(
					profile.update({
						lengthUnit: 'cm',
						addMeasurements: [{ kind: 'waist', value: 4000 }]
					})
				).rejects.toBeInstanceOf(ValidationError);
				expect((await profile.get()).lengthUnit).toBe('in');
			});
		});

		describe('current sizes', () => {
			it('stores each size in the spelling of its list, and clears one with null', async () => {
				const { profile: after } = await profile.update({
					currentSizes: { womens_plus_numeric: '22 plus', womens_plus: '3x', bra: '40 dd' }
				});
				expect(after.currentSizes.map((c) => [c.sizeSystem, c.size])).toEqual([
					['womens_plus', '3X'],
					['womens_plus_numeric', '22W'],
					['bra', '40DD']
				]);
				const { profile: cleared } = await profile.update({ currentSizes: { bra: null } });
				expect(cleared.currentSizes.map((c) => c.sizeSystem)).toEqual([
					'womens_plus',
					'womens_plus_numeric'
				]);
			});

			it('refuses a size that is not in the list of its system', async () => {
				await expect(
					profile.update({ currentSizes: { womens_plus_numeric: '23W' } })
				).rejects.toBeInstanceOf(ValidationError);
				await expect(
					profile.update({ currentSizes: { other: 'XL' } as never })
				).rejects.toBeInstanceOf(ValidationError);
			});
		});

		describe('fit status', () => {
			it('keeps a manual value and still saves the other changes of an edit', async () => {
				const leggings = await items.create({
					category: 'bottoms',
					section: 'Leggings',
					name: 'Athletic leggings',
					sizeSystem: 'womens_plus',
					size: '3X'
				});
				await items.update(leggings.id, { fitStatus: 'fits' });
				const saved = await items.update(leggings.id, {
					name: 'Running leggings',
					fit: 'fitted',
					rise: 'high'
				});
				expect(saved).toMatchObject({
					name: 'Running leggings',
					fit: 'fitted',
					rise: 'high',
					fitStatus: 'fits',
					fitStatusSource: 'manual'
				});
				expect(await items.get(leggings.id)).toMatchObject({ fit: 'fitted', rise: 'high' });
			});

			it('is unknown with no current size', async () => {
				const item = await skirt('22W');
				expect(item).toMatchObject({ fitStatus: null, fitStatusSource: null });
			});

			it('infers on create, and again when the current size changes', async () => {
				await profile.update({ currentSizes: { womens_plus_numeric: '22W' } });
				const small = await skirt('20W');
				const same = await skirt('22W');
				const big = await skirt('24W');
				expect([small, same, big].map((i) => i.fitStatus)).toEqual([
					'too_small',
					'fits',
					'too_big'
				]);
				expect(same.fitStatusSource).toBe('inferred');

				const { refitted } = await profile.update({ currentSizes: { womens_plus_numeric: '24W' } });
				// The 20W skirt stays too small. The other two change.
				expect(refitted).toBe(2);
				const after = await items.getMany([small.id, same.id, big.id]);
				expect(after.map((i) => i.fitStatus)).toEqual(['too_small', 'too_small', 'fits']);

				await profile.update({ currentSizes: { womens_plus_numeric: null } });
				expect((await items.get(big.id))?.fitStatus).toBeNull();
			});

			it('never infers across systems', async () => {
				await profile.update({ currentSizes: { womens: '2XL' } });
				const tee = await items.create({
					category: 'tops',
					section: 'T-shirts',
					name: 'Tee',
					sizeSystem: 'unisex',
					size: '2XL'
				});
				expect(tee.fitStatus).toBeNull();
			});

			it('keeps a manual value through size and current size changes', async () => {
				await profile.update({ currentSizes: { womens_plus_numeric: '22W' } });
				// A 22W skirt that is snug but wearable, next to 22W trousers that do not fit.
				const snugSkirt = await skirt('22W', { fitStatus: 'snug' });
				const trousers = await items.create({
					category: 'bottoms',
					section: 'Trousers',
					name: 'Trousers',
					sizeSystem: 'womens_plus_numeric',
					size: '22W'
				});
				const changed = await items.update(trousers.id, { fitStatus: 'Too small' });
				expect(changed).toMatchObject({ fitStatus: 'too_small', fitStatusSource: 'manual' });
				expect(snugSkirt).toMatchObject({ fitStatus: 'snug', fitStatusSource: 'manual' });

				await profile.update({ currentSizes: { womens_plus_numeric: '20W' } });
				await items.update(trousers.id, { size: '24W', name: 'Wide trousers' });
				const after = await items.getMany([snugSkirt.id, trousers.id]);
				expect(after.map((i) => [i.fitStatus, i.fitStatusSource])).toEqual([
					['snug', 'manual'],
					['too_small', 'manual']
				]);
			});

			it('confirms an inferred value as manual, and goes back to inference with null', async () => {
				await profile.update({ currentSizes: { womens_plus_numeric: '22W' } });
				const item = await skirt('22W');
				const confirmed = await items.update(item.id, { fitStatus: 'fits' });
				expect(confirmed.fitStatusSource).toBe('manual');
				await items.update(item.id, { fitStatus: 'loose' });
				const reset = await items.update(item.id, { fitStatus: null });
				expect(reset).toMatchObject({ fitStatus: 'fits', fitStatusSource: 'inferred' });
			});

			it('infers again when the size of a variant changes', async () => {
				await profile.update({ currentSizes: { womens_plus_numeric: '22W' } });
				const item = await skirt('22W');
				const bigger = await items.update(item.id, { size: '26W' });
				expect(bigger.fitStatus).toBe('too_big');
				const none = await items.update(item.id, { sizeSystem: null });
				expect(none).toMatchObject({ fitStatus: null, fitStatusSource: null });
			});

			it('gives a variant its own fit status', async () => {
				await profile.update({ currentSizes: { womens_plus_numeric: '22W' } });
				const base = await skirt('22W');
				const variant = await items.addVariant(base.id, {
					color: 'black',
					sizeSystem: 'womens_plus_numeric',
					size: '18W'
				});
				expect(variant.fitStatus).toBe('too_small');
				const manual = await items.addVariant(base.id, { color: 'red', fitStatus: 'loose' });
				expect(manual).toMatchObject({ fitStatus: 'loose', fitStatusSource: 'manual' });
				expect((await items.get(base.id))?.fitStatus).toBe('fits');
			});

			it('refuses a fit status that is not in the list', async () => {
				const item = await skirt('22W');
				await expect(items.update(item.id, { fitStatus: 'tight' })).rejects.toBeInstanceOf(
					ValidationError
				);
			});

			it('filters by one value, a list, and the shortcuts', async () => {
				await profile.update({ currentSizes: { womens_plus_numeric: '22W' } });
				const small = await skirt('20W');
				const same = await skirt('22W');
				const snug = await skirt('22W', { fitStatus: 'snug', name: 'Snug skirt' });
				const big = await skirt('24W');
				const unknown = await items.create({ category: 'tops', section: 'T-shirts', name: 'Tee' });
				const ids = async (fitStatus: string | string[]) =>
					(await items.search({ fitStatus })).map((i) => i.id).sort();
				expect(await ids('fits')).toEqual([same.id]);
				expect(await ids(['too_small', 'Too big'])).toEqual([small.id, big.id].sort());
				expect(await ids('wearable')).toEqual([same.id, snug.id].sort());
				expect(await ids('outgrown')).toEqual([small.id, big.id].sort());
				expect(await ids('unknown')).toEqual([unknown.id]);
				expect(await ids(['wearable', 'unknown'])).toEqual([same.id, snug.id, unknown.id].sort());
				expect(await items.count({ fitStatus: 'outgrown' })).toBe(2);
				await expect(items.search({ fitStatus: 'banana' })).rejects.toBeInstanceOf(ValidationError);
			});
		});
	});
}
