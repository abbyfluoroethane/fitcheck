// In-memory fakes of the item service and the photo service. Import them from *.test.ts files
// only. They obey the same contracts as the real services, so a builder can test the MCP tools
// or a route before the real services exist.
//
// The fake photo service does no image work. Every image it returns is TINY_JPEG.

import { defaultUnit } from '../../shared/units';
import { compareVariants, distinctValues, splitStyles } from '../items';
import { findOption, LIST_FIELDS, NO_STYLE, SHARED_STYLE_FIELDS } from '../../shared/styles';
import { SIZE_SYSTEMS, sizeFilterValues, type SizeSystem } from '../../shared/sizes';
import { resolveFitStatus, type CurrentSizes } from '../../shared/fit-status';
import {
	compareMeasurements,
	latestMeasurements,
	profileUpdateSchema,
	toCm,
	type CurrentSize,
	type LengthUnit,
	type Measurement,
	type Profile
} from '../../shared/profile';
import { checkCurrentSizes, measurementError, type ProfileService } from '../profile';
import { ulid } from 'ulid';
import { DEFAULT_SECTIONS, canonicalSection, isDefaultSection } from '../../shared/sections';
import {
	CATEGORIES,
	CATEGORY_LABELS,
	GROUP_FIELDS,
	itemCreateSchema,
	itemFiltersSchema,
	itemUpdateSchema,
	variantCreateSchema,
	type CategorySections,
	type ItemGroup,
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
import { parseOrThrow, sizeOrThrow, stylesOrThrow } from '../validate';

/** A valid 8 x 8 px JPEG. */
export const TINY_JPEG = Buffer.from(
	'/9j/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAIAAgDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAwX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCkAUzv/9k=',
	'base64'
);

type StoredItem = Omit<Item, 'primaryPhotoId'>;

export interface FakeServices extends Services {
	/** The ids of all photos that the fake holds, for assertions. */
	photoIds(): string[];
	/** The addresses that saveFromUrl got, for assertions. */
	fetchedUrls: string[];
}

export interface FakeOptions {
	/** Act as if REMBG_URL is set. Default false. */
	backgroundRemover?: boolean;
}

/** Makes a fake item service and a fake photo service that share one in-memory state. */
export function createFakeServices(fakeOptions: FakeOptions = {}): FakeServices {
	const options = { backgroundRemover: fakeOptions.backgroundRemover ?? false };
	const fetchedUrls: string[] = [];
	const items = new Map<string, StoredItem>();
	const currentSizes = new Map<SizeSystem, CurrentSize>();
	const measurements = new Map<string, Measurement>();
	let lengthUnit: LengthUnit = 'in';
	const current = (): CurrentSizes =>
		Object.fromEntries([...currentSizes.values()].map((entry) => [entry.sizeSystem, entry.size]));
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
	const siblingsOf = (stored: StoredItem): StoredItem[] =>
		[...items.values()].filter(
			(other) => other.groupId === stored.groupId && other.id !== stored.id
		);
	const syncGroup = (stored: StoredItem) => {
		for (const other of siblingsOf(stored)) {
			for (const field of [...GROUP_FIELDS, ...SHARED_STYLE_FIELDS]) {
				(other as unknown as Record<string, unknown>)[field] = stored[field];
			}
			other.updatedAt = stored.updatedAt;
		}
	};
	const toDetail = (stored: StoredItem): ItemDetail => ({
		...toItem(stored),
		photos: photosOf(stored.id).map((photo) => ({ ...photo })),
		variants: siblingsOf(stored).map(toItem).sort(compareVariants)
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
		if (filters.sizeSystem && stored.sizeSystem !== filters.sizeSystem) return false;
		if (
			filters.size &&
			!sizeFilterValues(filters.size, filters.sizeSystem).includes(
				(stored.size ?? '').toLowerCase()
			)
		)
			return false;
		if (filters.tag && !stored.tags.includes(filters.tag)) return false;
		for (const field of LIST_FIELDS) {
			const wanted = filters[field];
			if (!wanted || wanted.length === 0) continue;
			const keys = wanted.map((raw) => {
				const option = findOption(field, raw);
				if (!option) throw new ValidationError([{ path: field, message: `Unknown ${field}` }]);
				return option.value;
			});
			if (!keys.includes(stored[field] ?? '')) return false;
		}
		if (filters.fitStatus) {
			const { statuses, unknown } = filters.fitStatus;
			const ok = stored.fitStatus ? statuses.includes(stored.fitStatus) : unknown;
			if (!ok) return false;
		}
		if (filters.text) {
			const text = filters.text;
			const fields = [
				stored.name,
				stored.brand,
				stored.model,
				stored.section,
				stored.color,
				stored.colorSecondary,
				stored.size,
				stored.fitNotes,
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
				const sized = sizeOrThrow(parsed.category, parsed.section, parsed);
				const styled = stylesOrThrow(parsed.category, parsed.section, splitStyles(parsed).styles);
				const time = now();
				const id = ulid();
				const stored: StoredItem = {
					id,
					groupId: id,
					category: parsed.category,
					section: canonicalSection(parsed.category, parsed.section),
					name: parsed.name,
					brand: parsed.brand ?? null,
					model: parsed.model ?? null,
					color: parsed.color,
					colorSecondary: parsed.colorSecondary ?? null,
					...sized,
					...NO_STYLE,
					fitNotes: null,
					...styled,
					...resolveFitStatus(parsed.fitStatus, sized, current()),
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
				const { tags, sizeSystem, size, sizeWidth, fitStatus, ...others } = parsed;
				const { styles, rest: fields } = splitStyles(others);
				const sized = sizeOrThrow(
					fields.category ?? stored.category,
					fields.section ?? stored.section,
					{ sizeSystem, size, sizeWidth },
					stored
				);
				for (const [key, value] of Object.entries(fields)) {
					if (value !== undefined) (stored as unknown as Record<string, unknown>)[key] = value;
				}
				Object.assign(stored, sized);
				const styled = stylesOrThrow(stored.category, stored.section, styles, stored.heel);
				Object.assign(stored, styled);
				Object.assign(stored, resolveFitStatus(fitStatus, sized, current(), stored));
				stored.section = canonicalSection(stored.category, stored.section);
				if (tags) stored.tags = cleanTags(tags);
				stored.updatedAt = now();
				if (
					GROUP_FIELDS.some((field) => fields[field] !== undefined) ||
					SHARED_STYLE_FIELDS.some((field) => styled[field] !== undefined)
				) {
					syncGroup(stored);
				}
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
				brands: distinctValues(rows.map((row) => row.brand))
			});
		},
		searchGroups(filters) {
			return Promise.resolve().then(() => {
				const { parsed, found } = allMatches(filters);
				const order: string[] = [];
				const byGroup = new Map<string, Item[]>();
				for (const stored of found) {
					if (!byGroup.has(stored.groupId)) {
						order.push(stored.groupId);
						byGroup.set(stored.groupId, []);
					}
					byGroup.get(stored.groupId)?.push(toItem(stored));
				}
				return order.slice(parsed.offset, parsed.offset + parsed.limit).map((groupId) => {
					const variants = (byGroup.get(groupId) ?? []).sort(compareVariants);
					const base = variants[0];
					const group: ItemGroup = {
						groupId,
						category: base.category,
						section: base.section,
						name: base.name,
						brand: base.brand,
						model: base.model,
						variants
					};
					return group;
				});
			});
		},
		countGroups(filters) {
			return Promise.resolve().then(
				() => new Set(allMatches(filters).found.map((stored) => stored.groupId)).size
			);
		},
		addVariant(baseId, input) {
			return Promise.resolve().then(() => {
				const parsed = parseOrThrow(variantCreateSchema, input);
				const base = mustGet(baseId);
				const sized = sizeOrThrow(base.category, base.section, parsed);
				const styled = stylesOrThrow(base.category, base.section, {
					fit: parsed.fit,
					fitNotes: parsed.fitNotes
				});
				const time = now();
				const shared = Object.fromEntries(SHARED_STYLE_FIELDS.map((field) => [field, base[field]]));
				const stored: StoredItem = {
					id: ulid(),
					groupId: base.groupId,
					category: base.category,
					section: base.section,
					name: base.name,
					brand: base.brand,
					model: base.model,
					color: parsed.color,
					colorSecondary: parsed.colorSecondary ?? null,
					...sized,
					...NO_STYLE,
					fitNotes: null,
					...shared,
					...styled,
					...resolveFitStatus(parsed.fitStatus, sized, current()),
					quantity: parsed.quantity,
					unit: parsed.unit ?? base.unit,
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
		joinGroup(id, targetId) {
			return Promise.resolve().then(() => {
				const stored = mustGet(id);
				const target = mustGet(targetId);
				if (id === targetId) {
					throw new ValidationError([
						{ path: 'targetId', message: 'An item cannot join its own group.' }
					]);
				}
				if (stored.groupId !== target.groupId) {
					for (const field of [...GROUP_FIELDS, ...SHARED_STYLE_FIELDS]) {
						(stored as unknown as Record<string, unknown>)[field] = target[field];
					}
					stored.groupId = target.groupId;
					stored.updatedAt = now();
				}
				return toDetail(stored);
			});
		},
		leaveGroup(id) {
			return Promise.resolve().then(() => {
				const stored = mustGet(id);
				if (siblingsOf(stored).length > 0) {
					stored.groupId = stored.groupId === id ? ulid() : id;
					stored.updatedAt = now();
				}
				return toDetail(stored);
			});
		}
	};

	const readProfile = (): Profile => {
		const history = [...measurements.values()].sort(compareMeasurements);
		return {
			lengthUnit,
			latest: latestMeasurements(history),
			history,
			currentSizes: SIZE_SYSTEMS.flatMap((system) => currentSizes.get(system) ?? [])
		};
	};

	const profileService: ProfileService = {
		get() {
			return Promise.resolve(readProfile());
		},
		update(patch) {
			return Promise.resolve().then(() => {
				const data = parseOrThrow(profileUpdateSchema, patch);
				const sizes = checkCurrentSizes(data.currentSizes ?? {});
				const unit = data.lengthUnit ?? lengthUnit;
				const stamp = now();
				const added = (data.addMeasurements ?? []).map((entry, index) => {
					const valueCm = toCm(entry.value, entry.unit ?? unit);
					const error = measurementError(entry.kind, valueCm, entry.unit ?? unit);
					if (error) {
						throw new ValidationError([{ path: `addMeasurements.${index}.value`, message: error }]);
					}
					const measured: Measurement = {
						id: ulid(),
						kind: entry.kind,
						valueCm,
						measuredOn: entry.measuredOn ?? stamp.slice(0, 10),
						createdAt: stamp
					};
					return measured;
				});
				for (const [index, id] of (data.removeMeasurements ?? []).entries()) {
					if (!measurements.has(id)) {
						throw new ValidationError([
							{ path: `removeMeasurements.${index}`, message: `No measurement with id ${id}` }
						]);
					}
				}
				lengthUnit = unit;
				for (const entry of added) measurements.set(entry.id, entry);
				for (const id of data.removeMeasurements ?? []) measurements.delete(id);
				const changed = new Set<SizeSystem>();
				for (const [system, size] of sizes) {
					if ((currentSizes.get(system)?.size ?? null) === size) continue;
					changed.add(system);
					if (size === null) currentSizes.delete(system);
					else currentSizes.set(system, { sizeSystem: system, size, updatedAt: stamp });
				}
				let refitted = 0;
				for (const stored of items.values()) {
					if (!stored.sizeSystem || !changed.has(stored.sizeSystem)) continue;
					const next = resolveFitStatus(undefined, stored, current(), stored);
					if (
						next.fitStatus === stored.fitStatus &&
						next.fitStatusSource === stored.fitStatusSource
					) {
						continue;
					}
					Object.assign(stored, next);
					refitted += 1;
				}
				return { profile: readProfile(), refitted };
			});
		}
	};

	const mustGetPhoto = (photoId: string): Photo => {
		const photo = photos.get(photoId);
		if (!photo) throw new NotFoundError('photo', photoId);
		return photo;
	};

	const photoService: PhotoService = {
		save(itemId, data, saveOptions) {
			return Promise.resolve().then(() => {
				mustGet(itemId);
				if (data.length === 0) throw new ValidationError([{ path: '', message: 'Empty file' }]);
				if (data.length > MAX_UPLOAD_BYTES) {
					throw new ValidationError([{ path: '', message: 'File too large' }]);
				}
				const current = photosOf(itemId);
				const isPrimary = current.length === 0 || saveOptions?.makePrimary === true;
				if (isPrimary) for (const other of current) other.isPrimary = false;
				const photo: Photo = {
					id: ulid(),
					itemId,
					isPrimary,
					hasCutout: options.backgroundRemover && saveOptions?.removeBackground !== false,
					createdAt: now()
				};
				photos.set(photo.id, photo);
				return { ...photo };
			});
		},
		saveFromUrl(itemId, url, saveOptions) {
			return Promise.resolve().then(async () => {
				mustGet(itemId);
				if (!/^https?:\/\//.test(url)) {
					throw new ValidationError([{ path: 'url', message: 'Use an http or https address.' }]);
				}
				fetchedUrls.push(url);
				return photoService.save(itemId, TINY_JPEG, saveOptions);
			});
		},
		canRemoveBackground() {
			return options.backgroundRemover;
		},
		removeBackground(photoId) {
			return Promise.resolve().then(() => {
				const photo = mustGetPhoto(photoId);
				if (!options.backgroundRemover) {
					throw new ValidationError([
						{ path: 'photo', message: 'Background removal is not set up.' }
					]);
				}
				photo.hasCutout = true;
				return { ...photo };
			});
		},
		restoreBackground(photoId) {
			return Promise.resolve().then(() => {
				const photo = mustGetPhoto(photoId);
				photo.hasCutout = false;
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

	return {
		items: itemService,
		photos: photoService,
		profile: profileService,
		photoIds: () => [...photos.keys()],
		fetchedUrls
	};
}
