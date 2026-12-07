import { describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '../server/errors';
import { TINY_JPEG, createFakeServices } from '../server/testing/fakes';
import {
	addPhoto,
	archiveItem,
	quickAdd,
	quickAddNextUrl,
	removePhoto,
	saveItem,
	setPrimaryPhoto,
	unarchiveItem
} from './actions';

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

describe('item actions', () => {
	async function setup() {
		const services = createFakeServices();
		const item = await services.items.create({ category: 'tops', section: 'Jeans', name: 'A' });
		const other = await services.items.create({ category: 'tops', section: 'Jeans', name: 'B' });
		const first = await services.photos.save(item.id, TINY_JPEG);
		const second = await services.photos.save(item.id, TINY_JPEG);
		const foreign = await services.photos.save(other.id, TINY_JPEG);
		return { services, item, first, second, foreign };
	}

	it('save changes fields and turns empty fields into null', async () => {
		const { services, item } = await setup();
		await services.items.update(item.id, { brand: 'Old' });
		const result = await saveItem(
			services,
			item.id,
			form({ name: 'New', brand: '', tags: 'a, b' })
		);
		expect(result.ok).toBe(true);
		const after = await services.items.get(item.id);
		expect(after).toMatchObject({ name: 'New', brand: null, tags: ['a', 'b'] });
	});

	it('save returns issues for a bad value', async () => {
		const { services, item } = await setup();
		const result = await saveItem(services, item.id, form({ name: '' }));
		expect(result.ok).toBe(false);
		expect((await services.items.get(item.id))?.name).toBe('A');
	});

	it('archive and unarchive work', async () => {
		const { services, item } = await setup();
		await archiveItem(services, item.id);
		expect((await services.items.get(item.id))?.archivedAt).not.toBeNull();
		await unarchiveItem(services, item.id);
		expect((await services.items.get(item.id))?.archivedAt).toBeNull();
	});

	it('throws NotFoundError for an item that does not exist', async () => {
		const { services } = await setup();
		await expect(archiveItem(services, 'nope')).rejects.toBeInstanceOf(NotFoundError);
	});

	it('addPhoto saves a photo and can make it primary', async () => {
		const { services, item, first } = await setup();
		const result = await addPhoto(services, item.id, form({ photo: jpeg(), makePrimary: 'on' }));
		expect(result.ok).toBe(true);
		const photos = await services.photos.list(item.id);
		expect(photos).toHaveLength(3);
		expect(photos.find((photo) => photo.isPrimary)?.id).not.toBe(first.id);
	});

	it('addPhoto refuses a missing file', async () => {
		const { services, item } = await setup();
		const result = await addPhoto(services, item.id, form({}));
		expect(result.ok).toBe(false);
	});

	it('setPrimary works for an own photo and refuses a photo of another item', async () => {
		const { services, item, second, foreign } = await setup();
		expect((await setPrimaryPhoto(services, item.id, form({ photoId: second.id }))).ok).toBe(true);
		expect((await services.photos.list(item.id))[0].id).toBe(second.id);
		const refused = await setPrimaryPhoto(services, item.id, form({ photoId: foreign.id }));
		expect(refused.ok).toBe(false);
		expect((await services.photos.list(foreign.itemId))[0].isPrimary).toBe(true);
	});

	it('removePhoto removes an own photo after confirm and refuses the rest', async () => {
		const { services, item, second, foreign } = await setup();
		const unconfirmed = await removePhoto(services, item.id, form({ photoId: second.id }));
		expect(unconfirmed.ok).toBe(false);
		expect(await services.photos.list(item.id)).toHaveLength(2);
		const refused = await removePhoto(
			services,
			item.id,
			form({ photoId: foreign.id, confirmed: '1' })
		);
		expect(refused.ok).toBe(false);
		expect(services.photoIds()).toContain(foreign.id);
		const done = await removePhoto(services, item.id, form({ photoId: second.id, confirmed: '1' }));
		expect(done.ok).toBe(true);
		expect(services.photoIds()).not.toContain(second.id);
	});
});
