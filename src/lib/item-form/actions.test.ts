import { describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '../server/errors';
import { TINY_JPEG, createFakeServices } from '../server/testing/fakes';
import {
	addPhoto,
	addVariant,
	archiveItem,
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

async function setup() {
	const services = createFakeServices();
	const item = await services.items.create({ category: 'tops', section: 'Jeans', name: 'A' });
	const other = await services.items.create({ category: 'tops', section: 'Jeans', name: 'B' });
	const first = await services.photos.save(item.id, TINY_JPEG);
	const second = await services.photos.save(item.id, TINY_JPEG);
	const foreign = await services.photos.save(other.id, TINY_JPEG);
	return { services, item, other, first, second, foreign };
}

describe('saveItem', () => {
	it('changes fields and turns empty fields into null', async () => {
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

	it('changes only the status when the form sends only the status', async () => {
		const { services, item } = await setup();
		await services.items.update(item.id, { brand: 'Keep', notes: 'Keep too' });
		const result = await saveItem(services, item.id, form({ status: 'love' }));
		expect(result.ok).toBe(true);
		expect(await services.items.get(item.id)).toMatchObject({
			status: 'love',
			brand: 'Keep',
			notes: 'Keep too',
			name: 'A'
		});
	});

	it('returns issues and the typed values for a bad value, and changes nothing', async () => {
		const { services, item } = await setup();
		const result = await saveItem(services, item.id, form({ name: '', brand: 'Typed' }));
		expect(result.ok).toBe(false);
		if (!result.ok) {
			expect(result.issues.some((issue) => issue.path === 'name')).toBe(true);
			expect(result.values).toMatchObject({ name: '', brand: 'Typed' });
		}
		expect(await services.items.get(item.id)).toMatchObject({ name: 'A', brand: null });
	});

	it('refuses an unknown status', async () => {
		const { services, item } = await setup();
		const result = await saveItem(services, item.id, form({ status: 'maybe' }));
		expect(result.ok).toBe(false);
		expect((await services.items.get(item.id))?.status).toBe('ok');
	});

	it('throws NotFoundError for an unknown item', async () => {
		const { services } = await setup();
		await expect(saveItem(services, 'nope', form({ name: 'X' }))).rejects.toBeInstanceOf(
			NotFoundError
		);
	});
});

describe('saveItem with style fields', () => {
	it('sets and clears posted style fields and keeps the ones the form does not post', async () => {
		const services = createFakeServices();
		const item = await services.items.create({
			category: 'bottoms',
			section: 'Jeans',
			name: 'Jeans',
			fit: 'relaxed',
			cut: 'straight',
			fitNotes: 'Long'
		});
		// The picker of a top does not post cut, so cut stays.
		const result = await saveItem(
			services,
			item.id,
			form({ category: 'tops', section: 'T-shirts', fit: '', neckline: 'V-neck', fitNotes: '' })
		);
		expect(result.ok).toBe(true);
		expect(await services.items.get(item.id)).toMatchObject({
			fit: null,
			cut: 'straight',
			neckline: 'v_neck',
			fitNotes: null
		});
	});

	it('puts a bad number on its field', async () => {
		const services = createFakeServices();
		const item = await services.items.create({ category: 'shoes', section: 'Heels', name: 'H' });
		const result = await saveItem(services, item.id, form({ heelHeight: '20' }));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.issues[0].path).toBe('heelHeight');
	});
});

describe('addVariant', () => {
	it('gives the variant its own fit and fit notes and the group style of the base', async () => {
		const services = createFakeServices();
		const item = await services.items.create({
			category: 'bottoms',
			section: 'Jeans',
			name: 'Jeans',
			fit: 'fitted',
			cut: 'straight'
		});
		const result = await addVariant(
			services,
			item.id,
			form({ color: 'black', fit: 'relaxed', fitNotes: 'Size up' })
		);
		expect(result.ok).toBe(true);
		if (result.ok) {
			expect(result.item).toMatchObject({ fit: 'relaxed', fitNotes: 'Size up', cut: 'straight' });
		}
	});

	it('puts the variant in the chosen location, or in the location of the base', async () => {
		const services = createFakeServices();
		const bin = await services.locations.create('Bin');
		const item = await services.items.create({ category: 'tops', section: 'Tees', name: 'Tee' });
		const moved = await addVariant(services, item.id, form({ color: 'red', locationId: bin.id }));
		const same = await addVariant(services, item.id, form({ color: 'blue' }));
		expect(moved.ok && moved.item?.locationId).toBe(bin.id);
		expect(same.ok && same.item?.locationId).toBe(item.locationId);
	});
});

describe('wear', () => {
	it('saves the wear state alone and sets the last worn date', async () => {
		const { services, item } = await setup();
		const result = await saveItem(services, item.id, form({ wear: 'dirty' }));
		expect(result.ok).toBe(true);
		const saved = await services.items.get(item.id);
		expect(saved).toMatchObject({ wear: 'dirty', name: 'A' });
		expect(saved?.lastWornAt).not.toBeNull();
	});
});

describe('addPhoto', () => {
	it('saves a photo and can make it primary', async () => {
		const { services, item, first } = await setup();
		const result = await addPhoto(services, item.id, form({ photo: jpeg(), makePrimary: 'on' }));
		expect(result.ok).toBe(true);
		const photos = await services.photos.list(item.id);
		expect(photos).toHaveLength(3);
		expect(photos.find((photo) => photo.isPrimary)?.id).not.toBe(first.id);
	});

	it('keeps the primary photo without makePrimary', async () => {
		const { services, item, first } = await setup();
		expect((await addPhoto(services, item.id, form({ photo: jpeg() }))).ok).toBe(true);
		expect((await services.photos.list(item.id))[0].id).toBe(first.id);
	});

	it('refuses a missing file', async () => {
		const { services, item } = await setup();
		const result = await addPhoto(services, item.id, form({}));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.issues[0].path).toBe('photo');
	});

	it('puts a refused file on the photo field', async () => {
		const { services, item } = await setup();
		services.photos.save = () =>
			Promise.reject(new ValidationError([{ path: '', message: 'Not an image' }]));
		const result = await addPhoto(services, item.id, form({ photo: jpeg() }));
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.issues).toEqual([{ path: 'photo', message: 'Not an image' }]);
	});

	it('throws NotFoundError for an unknown item', async () => {
		const { services } = await setup();
		await expect(addPhoto(services, 'nope', form({ photo: jpeg() }))).rejects.toBeInstanceOf(
			NotFoundError
		);
	});
});

describe('setPrimaryPhoto', () => {
	it('makes an own photo primary', async () => {
		const { services, item, second } = await setup();
		expect((await setPrimaryPhoto(services, item.id, form({ photoId: second.id }))).ok).toBe(true);
		expect((await services.photos.list(item.id))[0].id).toBe(second.id);
	});

	it('refuses a photo of another item', async () => {
		const { services, item, foreign } = await setup();
		const refused = await setPrimaryPhoto(services, item.id, form({ photoId: foreign.id }));
		expect(refused.ok).toBe(false);
		if (!refused.ok) expect(refused.issues[0].path).toBe('photoId');
		expect((await services.photos.list(foreign.itemId))[0].isPrimary).toBe(true);
	});

	it('refuses a form with no photo id', async () => {
		const { services, item } = await setup();
		expect((await setPrimaryPhoto(services, item.id, form({}))).ok).toBe(false);
	});

	it('throws NotFoundError for an unknown item', async () => {
		const { services, second } = await setup();
		await expect(
			setPrimaryPhoto(services, 'nope', form({ photoId: second.id }))
		).rejects.toBeInstanceOf(NotFoundError);
	});
});

describe('removePhoto', () => {
	it('removes an own photo after confirm', async () => {
		const { services, item, second } = await setup();
		const done = await removePhoto(services, item.id, form({ photoId: second.id, confirmed: '1' }));
		expect(done.ok).toBe(true);
		expect(services.photoIds()).not.toContain(second.id);
	});

	it('refuses a remove with no confirm', async () => {
		const { services, item, second } = await setup();
		const unconfirmed = await removePhoto(services, item.id, form({ photoId: second.id }));
		expect(unconfirmed.ok).toBe(false);
		expect(await services.photos.list(item.id)).toHaveLength(2);
	});

	it('refuses a photo of another item, even with confirm', async () => {
		const { services, item, foreign } = await setup();
		const refused = await removePhoto(
			services,
			item.id,
			form({ photoId: foreign.id, confirmed: '1' })
		);
		expect(refused.ok).toBe(false);
		expect(services.photoIds()).toContain(foreign.id);
	});

	it('throws NotFoundError for an unknown item', async () => {
		const { services, second } = await setup();
		await expect(
			removePhoto(services, 'nope', form({ photoId: second.id, confirmed: '1' }))
		).rejects.toBeInstanceOf(NotFoundError);
	});
});

describe('archiveItem and unarchiveItem', () => {
	it('archive and unarchive work', async () => {
		const { services, item } = await setup();
		expect((await archiveItem(services, item.id)).ok).toBe(true);
		expect((await services.items.get(item.id))?.archivedAt).not.toBeNull();
		expect((await unarchiveItem(services, item.id)).ok).toBe(true);
		expect((await services.items.get(item.id))?.archivedAt).toBeNull();
	});

	it('throw NotFoundError for an unknown item', async () => {
		const { services } = await setup();
		await expect(archiveItem(services, 'nope')).rejects.toBeInstanceOf(NotFoundError);
		await expect(unarchiveItem(services, 'nope')).rejects.toBeInstanceOf(NotFoundError);
	});
});
