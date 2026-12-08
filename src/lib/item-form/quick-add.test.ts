import { describe, expect, it } from 'vitest';
import { ValidationError } from '../server/errors';
import { TINY_JPEG, createFakeServices } from '../server/testing/fakes';
import { quickAdd, quickAddDefaults, quickAddNextUrl } from './quick-add';

const form = (fields: Record<string, string | File>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
};
const jpeg = () => new File([new Uint8Array(TINY_JPEG)], 'a.jpg', { type: 'image/jpeg' });
const base = { category: 'tops', section: 'T-shirts', name: 'Black tee' };

describe('quickAdd', () => {
	it('makes an item with a primary photo', async () => {
		const services = createFakeServices();
		const result = await quickAdd(services, form({ ...base, photo: jpeg() }));
		expect(result.ok && result.photoFailed).toBe(false);
		const item = await services.items.get(result.ok ? result.item.id : '');
		expect(item?.primaryPhotoId).not.toBeNull();
		expect(item?.photos).toHaveLength(1);
	});

	it('makes an item with no photo when the file is empty', async () => {
		const services = createFakeServices();
		const result = await quickAdd(
			services,
			form({ ...base, photo: new File([], '', { type: 'application/octet-stream' }) })
		);
		expect(result.ok).toBe(true);
		expect(services.photoIds()).toEqual([]);
		expect(await services.items.count()).toBe(1);
	});

	it('returns issues and makes no item when the name is empty', async () => {
		const services = createFakeServices();
		const result = await quickAdd(services, form({ ...base, name: '  ' }));
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.issues.some((issue) => issue.path === 'name')).toBe(true);
			expect(result.values.category).toBe('tops');
		}
		expect(await services.items.count()).toBe(0);
	});

	it('keeps the item when the photo is refused', async () => {
		const services = createFakeServices();
		services.photos.save = () =>
			Promise.reject(new ValidationError([{ path: '', message: 'Not an image' }]));
		const result = await quickAdd(services, form({ ...base, photo: jpeg() }));
		expect(result.ok && result.photoFailed).toBe(true);
		expect(await services.items.count()).toBe(1);
	});

	it('builds the address of the next empty form', async () => {
		const services = createFakeServices();
		const result = await quickAdd(services, form(base));
		const url = quickAddNextUrl(result.ok ? result.item : (undefined as never));
		expect(url).toMatch(/^\/add\?category=tops&section=T-shirts&saved=/);
	});
});

describe('quickAddDefaults', () => {
	it('reads the category and the section, and drops a bad category', () => {
		expect(quickAddDefaults(new URLSearchParams('category=shoes&section=Boots'))).toEqual({
			category: 'shoes',
			section: 'Boots'
		});
		expect(quickAddDefaults(new URLSearchParams('category=hats'))).toEqual({
			category: '',
			section: ''
		});
	});
});
