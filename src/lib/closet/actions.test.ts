import { describe, expect, it } from 'vitest';
import { createFakeServices } from '../server/testing/fakes';
import { bulkAction } from './actions';

const form = (entries: [string, string][]) => {
	const data = new FormData();
	for (const [key, value] of entries) data.append(key, value);
	return data;
};

const tee = (services: ReturnType<typeof createFakeServices>, name: string) =>
	services.items.create({ category: 'tops', section: 'T-shirts', name });

describe('bulkAction', () => {
	it('marks the items of the form dirty, then clean', async () => {
		const services = createFakeServices();
		const a = await tee(services, 'A');
		const b = await tee(services, 'B');
		const c = await tee(services, 'C');
		const ids: [string, string][] = [
			['id', a.id],
			['id', b.id]
		];
		expect(await bulkAction(services, form([...ids, ['wear', 'dirty']]))).toEqual({
			ok: true,
			count: 2
		});
		expect((await services.items.get(a.id))?.wear).toBe('dirty');
		expect((await services.items.get(c.id))?.wear).toBe('clean');
		expect(
			await bulkAction(
				services,
				form([
					['id', a.id],
					['wear', 'clean']
				])
			)
		).toEqual({
			ok: true,
			count: 1
		});
		expect((await services.items.get(a.id))?.wear).toBe('clean');
		expect((await services.items.get(b.id))?.wear).toBe('dirty');
	});

	it('moves the items of the form', async () => {
		const services = createFakeServices();
		const bin = await services.locations.create('Bin');
		const a = await tee(services, 'A');
		const result = await bulkAction(
			services,
			form([
				['id', a.id],
				['locationId', bin.id]
			])
		);
		expect(result).toEqual({ ok: true, count: 1 });
		expect((await services.items.get(a.id))?.locationId).toBe(bin.id);
	});

	it('refuses a form with no change, an unknown item or an unknown location', async () => {
		const services = createFakeServices();
		const a = await tee(services, 'A');
		expect(await bulkAction(services, form([['id', a.id]]))).toEqual({
			ok: false,
			error: 'Choose a location, or clean or dirty'
		});
		expect(
			await bulkAction(
				services,
				form([
					['id', a.id],
					['id', 'nope'],
					['wear', 'dirty']
				])
			)
		).toEqual({
			ok: false,
			error: 'Some items or the location are gone. Reload and try again.'
		});
		expect((await services.items.get(a.id))?.wear).toBe('clean');
		const bad = await bulkAction(
			services,
			form([
				['id', a.id],
				['locationId', 'nope']
			])
		);
		expect(bad.ok).toBe(false);
	});
});
