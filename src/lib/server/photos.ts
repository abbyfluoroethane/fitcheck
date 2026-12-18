// The photo service. It owns the photo files and all writes to the photo table.
// The web UI and the MCP tools call ONLY this service for photos.
//
// Work package B implements createPhotoService. The interface is frozen: a change to it needs
// a note in the builder's report.
//
// File layout under PHOTOS_DIR (paths in the database are relative to PHOTOS_DIR):
//   <itemId>/<photoId>.original.<ext>   the upload, unchanged
//   <itemId>/<photoId>.cutout.png       the upload with its background removed (optional)
//   <itemId>/<photoId>.thumb.jpg        longest side THUMB_SIZE px
//   <itemId>/<photoId>.mcp.jpg          longest side MCP_SIZE px
//   <itemId>/<photoId>.<sm|md|lg>.webp  the studio image, longest side SM, MD and LG px
//
// Every copy comes from the studio image (photos/studio.ts): cropped, color corrected, with a
// shadow when there is a cutout. The WebP copies keep the transparency. The JPEG copies are
// flattened onto the light tile color. The original and the cutout never change.
// A service belongs to one user: a photo of another user's item acts as an unknown photo.

import fs from 'node:fs/promises';
import path from 'node:path';
import { and, asc, desc, eq, inArray, lt } from 'drizzle-orm';
import { ulid } from 'ulid';
import type { Photo, PhotoVariant } from '../shared/types';
import type { Db } from './db';
import { item, photo, type PhotoRow } from './db/schema';
import sharp from 'sharp';
import { NotFoundError, ValidationError } from './errors';
import { columnsFor, renderContactSheet } from './photos/contact-sheet';
import type { BackgroundRemover } from './photos/background';
import { fetchPublicImage, type ImageFetcher } from './photos/fetch-url';
import { contentTypeForExt, detectFormat, makeJpegCopy, makeWebpCopy } from './photos/image';
import { STUDIO_VERSION, TILE_LIGHT, makeStudio } from './photos/studio';

export const THUMB_SIZE = 400;
export const MCP_SIZE = 1024;
/** Longest sides of the WebP copies of the studio image. */
export const WEBP_SIZES = { sm: 480, md: 960, lg: 2133 } as const;
type WebpVariant = keyof typeof WEBP_SIZES;
const WEBP_VARIANTS = Object.keys(WEBP_SIZES) as WebpVariant[];
/** The copy that the route serves for a WebP size until the photo is made again. */
const STALE_FALLBACK: Record<WebpVariant, 'thumb' | 'mcp'> = { sm: 'thumb', md: 'mcp', lg: 'mcp' };

/** The path of a WebP copy, next to the thumb. */
export function webpPath(row: Pick<PhotoRow, 'itemId' | 'id'>, variant: WebpVariant): string {
	return `${row.itemId}/${row.id}.${variant}.webp`;
}
/** Largest upload that the service accepts, in bytes. */
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const CONTACT_SHEET_MAX_ITEMS = 20;

export interface PhotoFile {
	/** Absolute path of the file. */
	path: string;
	/** For example image/jpeg. */
	contentType: string;
	/** Size in bytes. */
	size: number;
}

/** One item to put on a contact sheet. */
export interface ContactSheetEntry {
	itemId: string;
	/** The label of the cell. The service cuts a long name. */
	name: string;
}

export interface ContactSheetCell {
	/** 1 for the top left cell. Counts left to right, then top to bottom. */
	position: number;
	/** 1 for the top row. */
	row: number;
	/** 1 for the left column. */
	column: number;
	itemId: string;
	name: string;
	/** False when the item has no photo. The cell then shows a placeholder with the name. */
	hasPhoto: boolean;
}

export interface ContactSheet {
	/** One JPEG with all cells in a grid. */
	jpeg: Buffer;
	columns: number;
	rows: number;
	/** One cell per entry, in the order of the entries. */
	cells: ContactSheetCell[];
}

export interface PhotoService {
	/**
	 * Stores an uploaded image for an item. Writes the original and makes the thumb and mcp
	 * copies with sharp. Both copies follow the EXIF orientation and carry no metadata.
	 * The first photo of an item becomes its primary photo. With `makePrimary: true`, the new
	 * photo becomes the primary photo and the old primary photo stays as a normal photo.
	 * Throws NotFoundError when the item is unknown. Throws ValidationError when the data is
	 * empty, larger than MAX_UPLOAD_BYTES, or not an image that sharp can read.
	 */
	save(itemId: string, data: Buffer, options?: SaveOptions): Promise<Photo>;

	/**
	 * Downloads an image from a public http or https address and saves it as save does.
	 * Throws ValidationError when the address is not allowed, the download fails or the data is
	 * not an image. Throws NotFoundError when the item is unknown.
	 */
	saveFromUrl(itemId: string, url: string, options?: SaveOptions): Promise<Photo>;

	/** True when a background remover is set up (REMBG_URL). */
	canRemoveBackground(): boolean;

	/**
	 * Removes the background of a photo again, from its original, and makes new copies.
	 * Throws NotFoundError when the photo is unknown. Throws ValidationError when no remover is
	 * set up or the remover fails.
	 */
	removeBackground(photoId: string): Promise<Photo>;

	/**
	 * Undoes the background removal: deletes the cutout and makes the copies from the original.
	 * Throws NotFoundError when the photo is unknown.
	 */
	restoreBackground(photoId: string): Promise<Photo>;

	/** Lists the photos of an item: the primary photo first, then oldest first. */
	list(itemId: string): Promise<Photo[]>;

	/**
	 * Makes a photo the primary photo of its item. Throws NotFoundError when the photo is
	 * unknown.
	 */
	setPrimary(photoId: string): Promise<Photo>;

	/**
	 * Deletes a photo: its row and its three files. When it was the primary photo, the oldest
	 * photo that remains becomes the primary photo. Throws NotFoundError when the photo is
	 * unknown.
	 */
	remove(photoId: string): Promise<void>;

	/**
	 * Finds the file of one variant of a photo, for the route that serves photos.
	 * Null when the photo is unknown or the file is not on disk.
	 */
	getFile(photoId: string, variant: PhotoVariant): Promise<PhotoFile | null>;

	/**
	 * Reads the mcp JPEG of the primary photo of an item. Null when the item has no photo.
	 * The MCP tool get_item sends these bytes as image content.
	 */
	readMcpJpeg(itemId: string): Promise<Buffer | null>;

	/**
	 * Makes one grid JPEG of the primary photos of up to CONTACT_SHEET_MAX_ITEMS items.
	 * Each cell shows its position number and the item name. An item with no photo gets a
	 * placeholder cell. Throws ValidationError when `entries` is empty or too long.
	 */
	contactSheet(entries: readonly ContactSheetEntry[]): Promise<ContactSheet>;
}

export interface SaveOptions {
	makePrimary?: boolean;
	/**
	 * Remove the background when a remover is set up. Default true. When the remover fails, the
	 * photo is saved without a cutout.
	 */
	removeBackground?: boolean;
}

export interface PhotoServiceOptions {
	/** Null or absent: photos keep their background. */
	backgroundRemover?: BackgroundRemover | null;
	/** For tests. Default: fetchPublicImage. */
	fetchImage?: ImageFetcher;
}

const THUMB_QUALITY = 80;
const MCP_QUALITY = 85;

/** The copies of a photo, made from its studio image. */
interface Copies {
	thumb: Buffer;
	mcp: Buffer;
	webp: Record<WebpVariant, Buffer>;
}

/** Makes the studio image of a photo and every copy of it. */
export async function makeCopies(original: Buffer, cutout: Buffer | null): Promise<Copies> {
	const studio = await makeStudio(original, cutout);
	const [thumb, mcp, sm, md, lg] = await Promise.all([
		makeJpegCopy(studio, THUMB_SIZE, THUMB_QUALITY, TILE_LIGHT),
		makeJpegCopy(studio, MCP_SIZE, MCP_QUALITY, TILE_LIGHT),
		makeWebpCopy(studio, WEBP_SIZES.sm, 82),
		makeWebpCopy(studio, WEBP_SIZES.md, 82),
		makeWebpCopy(studio, WEBP_SIZES.lg, 85)
	]);
	return { thumb, mcp, webp: { sm, md, lg } };
}

/** The files to write for the copies of a row. */
function copyFiles(row: PhotoRow, copies: Copies): [string, Buffer][] {
	return [
		[row.thumbPath, copies.thumb],
		[row.mcpPath, copies.mcp],
		...WEBP_VARIANTS.map((variant): [string, Buffer] => [
			webpPath(row, variant),
			copies.webp[variant]
		])
	];
}

function toPhoto(row: PhotoRow): Photo {
	return {
		id: row.id,
		itemId: row.itemId,
		isPrimary: row.isPrimary,
		hasCutout: row.cutoutPath !== null,
		createdAt: row.createdAt
	};
}

function isMissingFile(err: unknown): boolean {
	return (err as NodeJS.ErrnoException | null)?.code === 'ENOENT';
}

/**
 * Makes the copies of up to `limit` photos again whose studio version is older than
 * STUDIO_VERSION, for every user, one at a time. It does not call the background remover: it
 * uses the cutout on disk. A photo that fails is logged and marked as done, so it cannot stop
 * the next ones. Returns how many photos it looked at. 0 means nothing is left.
 */
export async function rebuildStalePhotos(
	db: Db,
	photosDir: string,
	limit: number
): Promise<number> {
	const root = path.resolve(photosDir);
	const inRoot = (relative: string): string | null => {
		const absolute = path.resolve(root, relative);
		const inside = path.relative(root, absolute);
		return !inside || inside.startsWith('..') || path.isAbsolute(inside) ? null : absolute;
	};
	const read = async (relative: string | null): Promise<Buffer | null> => {
		const absolute = relative ? inRoot(relative) : null;
		if (!absolute) return null;
		return fs.readFile(absolute).catch((err) => {
			if (isMissingFile(err)) return null;
			throw err;
		});
	};
	const rows = db
		.select()
		.from(photo)
		.where(lt(photo.studioVersion, STUDIO_VERSION))
		.orderBy(desc(photo.isPrimary), asc(photo.createdAt))
		.limit(limit)
		.all();
	for (const row of rows) {
		try {
			const original = await read(row.originalPath);
			if (!original) throw new Error(`The original ${row.originalPath} is missing.`);
			const cutout = await read(row.cutoutPath);
			const copies = await makeCopies(original, cutout);
			for (const [relative, bytes] of copyFiles(row, copies)) {
				const absolute = inRoot(relative);
				if (absolute) await fs.writeFile(absolute, bytes);
			}
		} catch (err) {
			console.error(
				`Could not make the studio copies of photo ${row.id}. It keeps its old copies.`,
				err
			);
		}
		db.update(photo).set({ studioVersion: STUDIO_VERSION }).where(eq(photo.id, row.id)).run();
	}
	return rows.length;
}

/** Makes the photo service of one user on a database and a photo directory. */
export function createPhotoService(
	db: Db,
	photosDir: string,
	ownerId: string,
	options: PhotoServiceOptions = {}
): PhotoService {
	if (!ownerId) throw new Error('A photo service needs an owner id.');
	const root = path.resolve(photosDir);
	const remover = options.backgroundRemover ?? null;
	const fetchImage = options.fetchImage ?? fetchPublicImage;

	/** The ids of this user's items, as a subquery. */
	const myItems = db.select({ id: item.id }).from(item).where(eq(item.ownerId, ownerId));
	const ownsItem = (itemId: string): boolean =>
		db
			.select({ id: item.id })
			.from(item)
			.where(and(eq(item.id, itemId), eq(item.ownerId, ownerId)))
			.get() !== undefined;

	/** The absolute path of a stored path. Null when the path leaves the photo directory. */
	const resolveStored = (relative: string): string | null => {
		const absolute = path.resolve(root, relative);
		const inside = path.relative(root, absolute);
		if (!inside || inside.startsWith('..') || path.isAbsolute(inside)) return null;
		return absolute;
	};

	const removeFiles = async (relativePaths: string[]) => {
		await Promise.all(
			relativePaths.map(async (relative) => {
				const absolute = resolveStored(relative);
				if (absolute) await fs.rm(absolute, { force: true });
			})
		);
	};

	const findPhoto = (photoId: string): PhotoRow | undefined =>
		db
			.select()
			.from(photo)
			.where(and(eq(photo.id, photoId), inArray(photo.itemId, myItems)))
			.get();

	const mustFindPhoto = (photoId: string): PhotoRow => {
		const row = findPhoto(photoId);
		if (!row) throw new NotFoundError('photo', photoId);
		return row;
	};

	const findPrimary = (itemId: string): PhotoRow | undefined =>
		db
			.select()
			.from(photo)
			.where(
				and(eq(photo.itemId, itemId), eq(photo.isPrimary, true), inArray(photo.itemId, myItems))
			)
			.get();

	const listRows = (itemId: string): PhotoRow[] =>
		db
			.select()
			.from(photo)
			.where(and(eq(photo.itemId, itemId), inArray(photo.itemId, myItems)))
			.orderBy(desc(photo.isPrimary), asc(photo.createdAt), asc(photo.id))
			.all();

	const readFileOrNull = async (relative: string): Promise<Buffer | null> => {
		const absolute = resolveStored(relative);
		if (!absolute) return null;
		try {
			return await fs.readFile(absolute);
		} catch (err) {
			if (isMissingFile(err)) return null;
			throw err;
		}
	};

	const checkUpload = (data: Buffer) => {
		if (!data || data.length === 0) {
			throw new ValidationError([{ path: 'photo', message: 'The file is empty. Choose a photo.' }]);
		}
		if (data.length > MAX_UPLOAD_BYTES) {
			const limit = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));
			throw new ValidationError([
				{ path: 'photo', message: `The file is larger than ${limit} MB. Choose a smaller photo.` }
			]);
		}
	};

	/** The cutout of an upload, or null when there is no remover or it fails. */
	const tryRemove = async (data: Buffer): Promise<Buffer | null> => {
		if (!remover) return null;
		try {
			// rembg reads fewer formats than sharp. Send it a PNG that follows the EXIF orientation.
			const png = await sharp(data, { failOn: 'error' }).rotate().png().toBuffer();
			return await remover.remove(png);
		} catch (err) {
			console.error('Background removal failed. The photo keeps its background.', err);
			return null;
		}
	};

	/**
	 * Writes new copies of a photo from its original and `cutout`, and the cutout file when
	 * `cutoutPath` is given. Marks the photo as made with the current studio version.
	 */
	const rewrite = async (
		row: PhotoRow,
		original: Buffer,
		cutout: Buffer | null,
		cutoutPath: string | null
	) => {
		const copies = await makeCopies(original, cutout);
		const writes = copyFiles(row, copies);
		if (cutoutPath && cutout) writes.push([cutoutPath, cutout]);
		for (const [relative, bytes] of writes) {
			const absolute = resolveStored(relative);
			if (absolute) await fs.writeFile(absolute, bytes);
		}
		db.update(photo).set({ studioVersion: STUDIO_VERSION }).where(eq(photo.id, row.id)).run();
	};

	return {
		async save(itemId, data, saveOptions = {}) {
			checkUpload(data);
			if (!ownsItem(itemId)) throw new NotFoundError('item', itemId);

			const format = await detectFormat(data);
			const cutout = saveOptions.removeBackground === false ? null : await tryRemove(data);
			const copies = await makeCopies(data, cutout);

			const id = ulid();
			const row: PhotoRow = {
				id,
				itemId,
				originalPath: `${itemId}/${id}.original.${format.ext}`,
				thumbPath: `${itemId}/${id}.thumb.jpg`,
				mcpPath: `${itemId}/${id}.mcp.jpg`,
				cutoutPath: cutout ? `${itemId}/${id}.cutout.png` : null,
				isPrimary: false,
				studioVersion: STUDIO_VERSION,
				createdAt: new Date().toISOString()
			};
			const files: [string, Buffer][] = [[row.originalPath, data], ...copyFiles(row, copies)];
			if (cutout && row.cutoutPath) files.push([row.cutoutPath, cutout]);

			const paths = files.map(([relative]) => relative);
			try {
				await fs.mkdir(path.join(root, itemId), { recursive: true });
				for (const [relative, bytes] of files) await fs.writeFile(path.join(root, relative), bytes);
				db.transaction((tx) => {
					const current = tx
						.select({ id: photo.id })
						.from(photo)
						.where(and(eq(photo.itemId, itemId), eq(photo.isPrimary, true)))
						.get();
					row.isPrimary = !current || saveOptions.makePrimary === true;
					if (current && row.isPrimary) {
						tx.update(photo).set({ isPrimary: false }).where(eq(photo.id, current.id)).run();
					}
					tx.insert(photo).values(row).run();
				});
			} catch (err) {
				await removeFiles(paths);
				throw err;
			}
			return toPhoto(row);
		},

		async saveFromUrl(itemId, url, saveOptions = {}) {
			if (!ownsItem(itemId)) throw new NotFoundError('item', itemId);
			const data = await fetchImage(url, MAX_UPLOAD_BYTES);
			return this.save(itemId, data, saveOptions);
		},

		canRemoveBackground() {
			return remover !== null;
		},

		async removeBackground(photoId) {
			const row = mustFindPhoto(photoId);
			if (!remover) {
				throw new ValidationError([
					{ path: 'photo', message: 'Background removal is not set up. Set REMBG_URL.' }
				]);
			}
			const original = await readFileOrNull(row.originalPath);
			if (!original) throw new NotFoundError('photo', photoId);
			let cutout: Buffer;
			try {
				cutout = await remover.remove(original);
			} catch (err) {
				console.error('Background removal failed', err);
				throw new ValidationError([
					{ path: 'photo', message: 'The background removal failed. Try again later.' }
				]);
			}
			const cutoutPath = row.cutoutPath ?? `${row.itemId}/${row.id}.cutout.png`;
			await rewrite(row, original, cutout, cutoutPath);
			db.update(photo).set({ cutoutPath }).where(eq(photo.id, row.id)).run();
			return toPhoto({ ...row, cutoutPath });
		},

		async restoreBackground(photoId) {
			const row = mustFindPhoto(photoId);
			if (!row.cutoutPath) return toPhoto(row);
			const original = await readFileOrNull(row.originalPath);
			if (!original) throw new NotFoundError('photo', photoId);
			await rewrite(row, original, null, null);
			db.update(photo).set({ cutoutPath: null }).where(eq(photo.id, row.id)).run();
			await removeFiles([row.cutoutPath]);
			return toPhoto({ ...row, cutoutPath: null });
		},

		list(itemId) {
			return Promise.resolve().then(() => listRows(itemId).map(toPhoto));
		},

		setPrimary(photoId) {
			return Promise.resolve().then(() =>
				db.transaction((tx) => {
					const target = findPhoto(photoId);
					if (!target) throw new NotFoundError('photo', photoId);
					if (!target.isPrimary) {
						tx.update(photo)
							.set({ isPrimary: false })
							.where(and(eq(photo.itemId, target.itemId), eq(photo.isPrimary, true)))
							.run();
						tx.update(photo).set({ isPrimary: true }).where(eq(photo.id, photoId)).run();
					}
					return toPhoto({ ...target, isPrimary: true });
				})
			);
		},

		async remove(photoId) {
			const removed = db.transaction((tx) => {
				const target = findPhoto(photoId);
				if (!target) throw new NotFoundError('photo', photoId);
				tx.delete(photo).where(eq(photo.id, photoId)).run();
				if (target.isPrimary) {
					const next = tx
						.select({ id: photo.id })
						.from(photo)
						.where(eq(photo.itemId, target.itemId))
						.orderBy(asc(photo.createdAt), asc(photo.id))
						.get();
					if (next) tx.update(photo).set({ isPrimary: true }).where(eq(photo.id, next.id)).run();
				}
				return target;
			});
			await removeFiles(
				[
					removed.originalPath,
					removed.thumbPath,
					removed.mcpPath,
					removed.cutoutPath,
					...WEBP_VARIANTS.map((variant) => webpPath(removed, variant))
				].filter((entry): entry is string => entry !== null)
			);
			// Remove the item directory when it is empty. A directory with files stays.
			await fs.rmdir(path.join(root, removed.itemId)).catch(() => undefined);
		},

		async getFile(photoId, variant) {
			const row = findPhoto(photoId);
			if (!row) return null;
			const pathOf = (name: PhotoVariant): string =>
				name === 'original'
					? row.originalPath
					: name === 'thumb'
						? row.thumbPath
						: name === 'mcp'
							? row.mcpPath
							: webpPath(row, name);
			const fileOf = async (name: PhotoVariant): Promise<PhotoFile | null> => {
				const absolute = resolveStored(pathOf(name));
				if (!absolute) return null;
				try {
					const stat = await fs.stat(absolute);
					if (!stat.isFile()) return null;
					const ext = path.extname(absolute).slice(1);
					return { path: absolute, contentType: contentTypeForExt(ext), size: stat.size };
				} catch (err) {
					if (isMissingFile(err)) return null;
					throw err;
				}
			};
			const file = await fileOf(variant);
			// A photo that is not made again yet has no WebP copies. Serve its old JPEG.
			if (!file && variant in STALE_FALLBACK) {
				return fileOf(STALE_FALLBACK[variant as WebpVariant]);
			}
			return file;
		},

		async readMcpJpeg(itemId) {
			const primary = findPrimary(itemId);
			return primary ? readFileOrNull(primary.mcpPath) : null;
		},

		async contactSheet(entries) {
			if (entries.length === 0 || entries.length > CONTACT_SHEET_MAX_ITEMS) {
				throw new ValidationError([
					{
						path: 'entries',
						message: `Give 1 to ${CONTACT_SHEET_MAX_ITEMS} items for a contact sheet. You gave ${entries.length}.`
					}
				]);
			}
			const columns = columnsFor(entries.length);
			const rows = Math.ceil(entries.length / columns);
			const images = await Promise.all(
				entries.map(async (entry) => {
					const primary = findPrimary(entry.itemId);
					return primary ? readFileOrNull(primary.mcpPath) : null;
				})
			);
			const cells: ContactSheetCell[] = entries.map((entry, index) => ({
				position: index + 1,
				row: Math.floor(index / columns) + 1,
				column: (index % columns) + 1,
				itemId: entry.itemId,
				name: entry.name,
				hasPhoto: images[index] !== null
			}));
			const jpeg = await renderContactSheet(
				cells.map((cell, index) => ({
					position: cell.position,
					name: cell.name,
					image: images[index]
				})),
				columns
			);
			return { jpeg, columns, rows, cells };
		}
	};
}
