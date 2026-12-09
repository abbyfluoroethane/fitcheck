// In-memory fakes of the item service and the photo service. Import them from *.test.ts files
// only. They obey the same contracts as the real services, so a builder can test the MCP tools
// or a route before the real services exist.
//
// The fake photo service does no image work. Every image it returns is TINY_JPEG.

import { defaultUnit } from '../../shared/units';
import { distinctValues } from '../items';
import { ulid } from 'ulid';
import { DEFAULT_SECTIONS, canonicalSection, isDefaultSection } from '../../shared/sections';
import {
	CATEGORIES,
	CATEGORY_LABELS,
	itemCreateSchema,
	itemFiltersSchema,
	itemUpdateSchema,
	type CategorySections,
	type Item,
	type ItemDetail,
	type ItemFilters,
	type ItemFiltersParsed,
	type Photo,
	type TagCount
} from '../../shared/types';
import { NotFoundError, ValidationError } from '../errors';
import type { ItemService } from '../items';
import {
	CONTACT_SHEET_MAX_ITEMS,
	MAX_UPLOAD_BYTES,
	type ContactSheet,
	type PhotoService
} from '../photos';
import type { Services } from '../services';
import { parseOrThrow } from '../validate';

/** A valid 8 x 8 px JPEG. */
export const TINY_JPEG = Buffer.from(
	'/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCkAUzv/9k=',
	'base64'
);

type StoredItem = Omit<Item, 'primaryPhotoId'>;

export interface FakeServices extends Services {
	/** The ids of all photos that the fake holds, for assertions. */
	photoIds(): string[];
}

/** Makes a fake item service and a fake photo service that share one in-memory state. */
export function createFakeServices(): FakeServices {
	const items = new Map<string, StoredItem>();
	const photos = new Map<string, Photo>();
	let clock = Date.parse('2026-01-01T00:00:00.000Z');
	/** Each call gives a later time, so tests can compare timestamps. */
	const now = () => new Date((clock += 1000)).toISOString();

	const photosOf = (itemId: string): Photo[] =>
		[...photos.values()]
			.filter((photo) => photo.itemId === itemId)
			.sort(
				(a, b) =>
					Number(b.isPrimary) - Number(a.isPrimary) ||
					a.createdAt.localeCompare(b.createdAt) ||
					a.id.localeCompare(b.id)
			);

	const toItem = (stored: StoredItem): Item => ({
		...stored,
		tags: [...stored.tags],
		primaryPhotoId: photosOf(stored.id).find((photo) => photo.isPrimary)?.id ?? null
	});
	const toDetail = (stored: StoredItem): ItemDetail => ({
		...toItem(stored),
		photos: photosOf(stored.id).map((photo) => ({ ...photo }))
	});
	const mustGet = (id: string): StoredItem => {
		const stored = items.get(id);
		if (!stored) throw new NotFoundError('item', id);
		return stored;
	};
	const cleanTags = (tags: string[]) => [...new Set(tags)].sort((a, b) => a.localeCompare(b));
	const has = (value: string | null, part: string) =>
		(value ?? '').toLowerCase().includes(part.toLowerCase());

	const matches = (stored: StoredItem, filters: ItemFiltersParsed): boolean => {
		if (!filters.includeArchived && stored.archivedAt) return false;
		if (filters.category && stored.category !== filters.category) return false;
		if (filters.status && stored.status !== filters.status) return false;
		if (filters.section && stored.section.toLowerCase() !== filters.section.toLowerCase())
			return false;
		if (
			filters.color &&
			!has(stored.color, filters.color) &&
			!has(stored.colorSecondary, filters.color)
		)
			return false;
		if (filters.tag && !stored.tags.includes(filters.tag)) return false;
		if (filters.text) {
			const text = filters.text;
			const fields = [
				stored.name,
				stored.brand,
				stored.section,
				stored.color,
				stored.colorSecondary,
				stored.fit,
				stored.notes,
				...stored.tags
			];
			if (!fields.some((field) => has(field, text))) return false;
		}
		return true;
	};

	const compare = (a: StoredItem, b: StoredItem) =>
		CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
		a.section.toLowerCase().localeCompare(b.section.toLowerCase()) ||
		a.name.toLowerCase().localeCompare(b.name.toLowerCase()) ||
		a.id.localeCompare(b.id);

	const allMatches = (filters: ItemFilters | undefined) => {
		const parsed = parseOrThrow(itemFiltersSchema, filters ?? {});
		return { parsed, found: [...items.values()].filter((it) => matches(it, parsed)).sort(compare) };
	};
	const live = () => [...items.values()].filter((stored) => !stored.archivedAt);

	const itemService: ItemService = {
		search(filters) {
			return Promise.resolve().then(() => {
				const { parsed, found } = allMatches(filters);
				return found.slice(parsed.offset, parsed.offset + parsed.limit).map(toItem);
			});
		},
		count(filters) {
			return Promise.resolve().then(() => allMatches(filters).found.length);
		},
		get(id) {
			const stored = items.get(id);
			return Promise.resolve(stored ? toDetail(stored) : null);
		},
		getMany(ids) {
			const found = [...new Set(ids)].flatMap((id) => {
				const stored = items.get(id);
				return stored ? [toItem(stored)] : [];
			});
			return Promise.resolve(found);
		},
		create(input) {
			return Promise.resolve().then(() => {
				const parsed = parseOrThrow(itemCreateSchema, input);
				const time = now();
				const stored: StoredItem = {
					id: ulid(),
					category: parsed.category,
					section: canonicalSection(parsed.category, parsed.section),
					name: parsed.name,
					brand: parsed.brand ?? null,
					color: parsed.color,
					colorSecondary: parsed.colorSecondary ?? null,
					size: parsed.size ?? null,
					fit: parsed.fit ?? null,
					quantity: parsed.quantity,
					unit: parsed.unit ?? defaultUnit(parsed.category, parsed.section),
					status: parsed.status,
					notes: parsed.notes,
					acquiredOn: parsed.acquiredOn ?? null,
					archivedAt: null,
					createdAt: time,
					updatedAt: time,
					tags: cleanTags(parsed.tags)
				};
				items.set(stored.id, stored);
				return toDetail(stored);
			});
		},
		update(id, patch) {
			return Promise.resolve().then(() => {
				const parsed = parseOrThrow(itemUpdateSchema, patch);
				const stored = mustGet(id);
				const { tags, ...fields } = parsed;
				for (const [key, value] of Object.entries(fields)) {
					if (value !== undefined) (stored as unknown as Record<string, unknown>)[key] = value;
				}
				stored.section = canonicalSection(stored.category, stored.section);
				if (tags) stored.tags = cleanTags(tags);
				stored.updatedAt = now();
				return toDetail(stored);
			});
		},
		archive(id) {
			return Promise.resolve().then(() => {
				const stored = mustGet(id);
				if (!stored.archivedAt) stored.archivedAt = stored.updatedAt = now();
				return toDetail(stored);
			});
		},
		unarchive(id) {
			return Promise.resolve().then(() => {
				const stored = mustGet(id);
				if (stored.archivedAt) {
					stored.archivedAt = null;
					stored.updatedAt = now();
				}
				return toDetail(stored);
			});
		},
		listSections() {
			const result: CategorySections[] = CATEGORIES.map((category) => {
				const inCategory = live().filter((stored) => stored.category === category);
				const counts = new Map<string, number>();
				for (const stored of inCategory) {
					counts.set(stored.section, (counts.get(stored.section) ?? 0) + 1);
				}
				const extra = [...counts.keys()]
					.filter((section) => !isDefaultSection(category, section))
					.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
				return {
					category,
					label: CATEGORY_LABELS[category],
					count: inCategory.length,
					sections: [
						...DEFAULT_SECTIONS[category].map((section) => ({
							section,
							count: counts.get(section) ?? 0,
							isDefault: true
						})),
						...extra.map((section) => ({
							section,
							count: counts.get(section) ?? 0,
							isDefault: false
						}))
					]
				};
			});
			return Promise.resolve(result);
		},
		listTags() {
			const counts = new Map<string, number>();
			for (const stored of live()) {
				for (const name of stored.tags) counts.set(name, (counts.get(name) ?? 0) + 1);
			}
			const result: TagCount[] = [...counts.entries()]
				.map(([name, count]) => ({ name, count }))
				.sort((a, b) => a.name.localeCompare(b.name));
			return Promise.resolve(result);
		},
		listColors() {
			const seen = new Map<string, string>();
			for (const stored of live()) {
				for (const color of [stored.color, stored.colorSecondary]) {
					if (color && !seen.has(color.toLowerCase())) seen.set(color.toLowerCase(), color);
				}
			}
			return Promise.resolve(
				[...seen.values()].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()))
			);
		},
		listFieldValues() {
			const rows = live();
			return Promise.resolve({
				brands: distinctValues(rows.map((row) => row.brand)),
				sizes: distinctValues(rows.map((row) => row.size)),
				fits: distinctValues(rows.map((row) => row.fit))
			});
		}
	};

	const mustGetPhoto = (photoId: string): Photo => {
		const photo = photos.get(photoId);
		if (!photo) throw new NotFoundError('photo', photoId);
		return photo;
	};

	const photoService: PhotoService = {
		save(itemId, data, options) {
			return Promise.resolve().then(() => {
				mustGet(itemId);
				if (data.length === 0) throw new ValidationError([{ path: '', message: 'Empty file' }]);
				if (data.length > MAX_UPLOAD_BYTES) {
					throw new ValidationError([{ path: '', message: 'File too large' }]);
				}
				const current = photosOf(itemId);
				const isPrimary = current.length === 0 || options?.makePrimary === true;
				if (isPrimary) for (const other of current) other.isPrimary = false;
				const photo: Photo = { id: ulid(), itemId, isPrimary, createdAt: now() };
				photos.set(photo.id, photo);
				return { ...photo };
			});
		},
		list(itemId) {
			return Promise.resolve(photosOf(itemId).map((photo) => ({ ...photo })));
		},
		setPrimary(photoId) {
			return Promise.resolve().then(() => {
				const photo = mustGetPhoto(photoId);
				for (const other of photosOf(photo.itemId)) other.isPrimary = other.id === photoId;
				return { ...photo };
			});
		},
		remove(photoId) {
			return Promise.resolve().then(() => {
				const photo = mustGetPhoto(photoId);
				photos.delete(photoId);
				const rest = photosOf(photo.itemId);
				if (photo.isPrimary && rest.length > 0) rest[0].isPrimary = true;
			});
		},
		getFile() {
			// The fake has no files on disk.
			return Promise.resolve(null);
		},
		readMcpJpeg(itemId) {
			return Promise.resolve(photosOf(itemId).some((photo) => photo.isPrimary) ? TINY_JPEG : null);
		},
		contactSheet(entries) {
			return Promise.resolve().then(() => {
				if (entries.length === 0 || entries.length > CONTACT_SHEET_MAX_ITEMS) {
					throw new ValidationError([
						{ path: 'entries', message: `Give 1 to ${CONTACT_SHEET_MAX_ITEMS} items` }
					]);
				}
				const columns = Math.min(entries.length, 5);
				const sheet: ContactSheet = {
					jpeg: TINY_JPEG,
					columns,
					rows: Math.ceil(entries.length / columns),
					cells: entries.map((entry, index) => ({
						position: index + 1,
						row: Math.floor(index / columns) + 1,
						column: (index % columns) + 1,
						itemId: entry.itemId,
						name: entry.name,
						hasPhoto: photosOf(entry.itemId).some((photo) => photo.isPrimary)
					}))
				};
				return sheet;
			});
		}
	};

	return { items: itemService, photos: photoService, photoIds: () => [...photos.keys()] };
}
