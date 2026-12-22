import { describe, expect, it } from 'vitest';
import { NotFoundError } from '../errors';
import { TINY_JPEG, createFakeServices } from './fakes';
import { describeItemServiceContract } from './item-service.contract';
import { describeProfileServiceContract } from './profile-service.contract';
import { describeLocationServiceContract } from './location-service.contract';

describeItemServiceContract('fake', () => createFakeServices().items);
describeProfileServiceContract('fake', () => createFakeServices());
describeLocationServiceContract('fake', () => createFakeServices());

describe('fake photo service', () => {
	it('keeps exactly one primary photo per item', async () => {
		const { items, photos } = createFakeServices();
		const item = await items.create({ category: 'shoes', section: 'Boots', name: 'Docs' });
		expect(await photos.readMcpJpeg(item.id)).toBeNull();

		const first = await photos.save(item.id, TINY_JPEG);
		const second = await photos.save(item.id, TINY_JPEG);
		expect(first.isPrimary).toBe(true);
		expect(second.isPrimary).toBe(false);
		expect((await items.get(item.id))?.primaryPhotoId).toBe(first.id);

		await photos.setPrimary(second.id);
		expect((await photos.list(item.id)).map((photo) => [photo.id, photo.isPrimary])).toEqual([
			[second.id, true],
			[first.id, false]
		]);

		await photos.remove(second.id);
		expect((await items.get(item.id))?.primaryPhotoId).toBe(first.id);
		expect(await photos.readMcpJpeg(item.id)).toEqual(TINY_JPEG);
		await expect(photos.save('nope', TINY_JPEG)).rejects.toBeInstanceOf(NotFoundError);
	});

	it('maps contact sheet cells to grid positions', async () => {
		const { photos } = createFakeServices();
		const entries = Array.from({ length: 7 }, (_, index) => ({
			itemId: `id${index}`,
			name: `n${index}`
		}));
		const sheet = await photos.contactSheet(entries);
		expect([sheet.columns, sheet.rows]).toEqual([5, 2]);
		expect(sheet.cells[5]).toEqual({
			position: 6,
			row: 2,
			column: 1,
			itemId: 'id5',
			name: 'n5',
			hasPhoto: false
		});
	});
});
