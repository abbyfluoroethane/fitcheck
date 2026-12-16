import { describe, expect, it } from 'vitest';
import { ValidationError } from '../server/errors';
import { TINY_JPEG, createFakeServices } from '../server/testing/fakes';
import {
	quickAdd,
	quickAddDefaults,
	quickAddEnd,
	quickAddIntent,
	quickAddIssues
} from './quick-add';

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

	it('reads the button that the user pressed', () => {
		expect(quickAddIntent(form({ intent: 'open' }))).toBe('open');
		expect(quickAddIntent(form({ intent: 'next' }))).toBe('next');
		expect(quickAddIntent(form({}))).toBe('next');
	});

	it('stays on the screen after "next"', async () => {
		const result = await quickAdd(createFakeServices(), form(base));
		if (!result.ok) throw new Error('expected a saved item');
		const end = quickAddEnd(result, 'next');
		expect(end).toEqual({
			kind: 'next',
			saved: {
				id: result.item.id,
				name: 'Black tee',
				category: result.item.category,
				photoId: null
			}
		});
	});

	it('goes to the item after "open"', async () => {
		const result = await quickAdd(createFakeServices(), form(base));
		if (!result.ok) throw new Error('expected a saved item');
		expect(quickAddEnd(result, 'open')).toEqual({ kind: 'open', url: `/items/${result.item.id}` });
	});

	it('goes to the item with a photo error when the photo is refused, even after "next"', async () => {
		const services = createFakeServices();
		services.photos.save = () =>
			Promise.reject(new ValidationError([{ path: '', message: 'Not an image' }]));
		const result = await quickAdd(services, form({ ...base, photo: jpeg() }));
		if (!result.ok) throw new Error('expected a saved item');
		expect(quickAddEnd(result, 'next')).toEqual({
			kind: 'open',
			url: `/items/${result.item.id}?photoError=1`
		});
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

describe('quickAddIssues', () => {
	it('says what to do when a required field is empty', async () => {
		const result = await quickAdd(
			createFakeServices(),
			form({ category: '', section: '', name: '' })
		);
		if (result.ok) throw new Error('expected issues');
		const messages = Object.fromEntries(
			quickAddIssues(result.issues).map((i) => [i.path, i.message])
		);
		expect(messages.name).toBe('Enter a name for this item.');
		expect(messages.category).toBe('Choose a category.');
	});
	it('keeps other messages', () => {
		const issues = [{ path: 'color', message: 'Too long' }];
		expect(quickAddIssues(issues)).toEqual(issues);
	});
});
