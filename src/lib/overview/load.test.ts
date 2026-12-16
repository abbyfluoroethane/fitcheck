import { describe, expect, it } from 'vitest';
import { createFakeServices, TINY_JPEG } from '../server/testing/fakes';
import { CATEGORIES } from '../shared/types';
import { ATTENTION_LIMIT, loadOverview, RECENT_LIMIT } from './load';

async function make(
	services: ReturnType<typeof createFakeServices>,
	name: string,
	extra: Record<string, unknown> = {},
	photo = true
) {
	const item = await services.items.create({
		category: 'tops',
		section: 'T-shirts',
		name,
		...extra
	});
	if (photo) await services.photos.save(item.id, TINY_JPEG);
	return item;
}

describe('loadOverview', () => {
	it('shows all eight categories with counts, also empty ones', async () => {
		const services = createFakeServices();
		await make(services, 'Tee');
		await make(services, 'Boots', { category: 'shoes', section: 'Boots' });
		await make(services, 'Old boots', { category: 'shoes', section: 'Boots' });
		const data = await loadOverview(services);
		expect(data.total).toBe(3);
		expect(data.categories.map((c) => c.category)).toEqual([...CATEGORIES]);
		const counts = Object.fromEntries(data.categories.map((c) => [c.category, c.count]));
		expect(counts).toMatchObject({ tops: 1, shoes: 2, bottoms: 0, outerwear: 0 });
		expect(data.categories[0].href).toBe('/closet?category=tops');
		expect(data.categories.find((c) => c.category === 'shoes')?.coverPhotoId).toBeTruthy();
		expect(data.categories.find((c) => c.category === 'bottoms')?.coverPhotoId).toBeNull();
	});

	it('takes a cover photo that the recent list does not show, when there is one', async () => {
		const services = createFakeServices();
		const old = await make(services, 'Old tee');
		for (let i = 0; i < RECENT_LIMIT; i++) await make(services, `New ${i}`);
		const data = await loadOverview(services);
		const tops = data.categories.find((c) => c.category === 'tops');
		const [withPhoto] = await services.items.search({ text: 'Old tee' });
		expect(withPhoto.id).toBe(old.id);
		expect(tops?.coverPhotoId).toBe(withPhoto.primaryPhotoId);
	});

	it('gives no groups and no items for an empty catalog', async () => {
		const data = await loadOverview(createFakeServices());
		expect(data.total).toBe(0);
		expect(data.attention).toEqual([]);
		expect(data.recent).toEqual([]);
	});

	it('lists the items with no photo', async () => {
		const services = createFakeServices();
		await make(services, 'With photo');
		await make(services, 'Bare', {}, false);
		const data = await loadOverview(services);
		expect(data.attention.map((g) => g.key)).toEqual(['no-photo']);
		expect(data.attention[0]).toMatchObject({
			count: 1,
			title: '1 item has no photo',
			href: '/closet?photo=none'
		});
		expect(data.attention[0].items.map((i) => i.name)).toEqual(['Bare']);
	});

	it('lists items to donate and rarely worn, up to the limit', async () => {
		const services = createFakeServices();
		for (let i = 0; i < 8; i++) await make(services, `Donate ${i}`, { status: 'donate' });
		await make(services, 'Rare', { status: 'rarely' });
		await make(services, 'Loved', { status: 'love' });
		const data = await loadOverview(services);
		const donate = data.attention.find((g) => g.key === 'donate');
		const rarely = data.attention.find((g) => g.key === 'rarely');
		expect(donate).toMatchObject({
			count: 8,
			title: '8 items to donate',
			href: '/closet?status=donate'
		});
		expect(donate?.items).toHaveLength(ATTENTION_LIMIT);
		expect(rarely).toMatchObject({ count: 1, href: '/closet?status=rarely' });
		expect(data.attention.map((g) => g.key)).toEqual(['donate', 'rarely']);
	});

	it('lists the newest items first, up to the limit', async () => {
		const services = createFakeServices();
		for (let i = 0; i < 15; i++) await make(services, `Item ${String(i).padStart(2, '0')}`);
		const data = await loadOverview(services);
		expect(data.recent).toHaveLength(RECENT_LIMIT);
		expect(data.recent[0].name).toBe('Item 14');
		expect(data.recent.at(-1)?.name).toBe('Item 03');
	});

	it('reads more than 500 items', async () => {
		const services = createFakeServices();
		for (let i = 0; i < 520; i++) await make(services, `Item ${i}`, {}, i !== 0 && i !== 519);
		const data = await loadOverview(services);
		expect(data.total).toBe(520);
		expect(data.attention[0]).toMatchObject({ key: 'no-photo', count: 2 });
		expect(data.recent[0].name).toBe('Item 519');
	});

	it('leaves out archived items', async () => {
		const services = createFakeServices();
		await make(services, 'Kept');
		const old = await make(services, 'Old', { status: 'donate' }, false);
		await services.items.archive(old.id);
		const data = await loadOverview(services);
		expect(data.total).toBe(1);
		expect(data.attention).toEqual([]);
		expect(data.recent.map((i) => i.name)).toEqual(['Kept']);
	});
});
