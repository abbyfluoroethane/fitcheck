import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { ulid } from 'ulid';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from './db';
import { item, photo as photoTable } from './db/schema';
import { STUDIO_VERSION } from './photos/studio';
import { NotFoundError, ValidationError } from './errors';
import {
	CONTACT_SHEET_MAX_ITEMS,
	MAX_UPLOAD_BYTES,
	MCP_SIZE,
	THUMB_SIZE,
	WEBP_SIZES,
	createPhotoService,
	rebuildStalePhotos,
	type PhotoService
} from './photos';
import { sheetSize } from './photos/contact-sheet';
import { createTestDb } from './testing/db';

function image(
	width: number,
	height: number,
	format: 'jpeg' | 'png' = 'jpeg',
	color = { r: 200, g: 40, b: 60 }
): Promise<Buffer> {
	const base = sharp({
		create: {
			width,
			height,
			channels: format === 'png' ? 4 : 3,
			background: format === 'png' ? { ...color, alpha: 0.5 } : color
		}
	});
	return format === 'png' ? base.png().toBuffer() : base.jpeg().toBuffer();
}

let db: Db;
let dir: string;
let photos: PhotoService;

const OWNER = 'owner-a';

function addItem(name = 'Black tee'): string {
	const id = ulid();
	const now = new Date().toISOString();
	db.insert(item)
		.values({
			id,
			ownerId: OWNER,
			groupId: id,
			category: 'tops',
			section: 'T-shirts',
			name,
			createdAt: now,
			updatedAt: now
		})
		.run();
	return id;
}

async function exists(file: string): Promise<boolean> {
	return fs.access(file).then(
		() => true,
		() => false
	);
}

beforeEach(async () => {
	db = createTestDb();
	dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fitcheck-photos-'));
	photos = createPhotoService(db, dir, OWNER);
});

afterEach(async () => {
	await fs.rm(dir, { recursive: true, force: true });
});

describe('save', () => {
	it('writes the original and every copy at the documented paths', async () => {
		const itemId = addItem();
		const original = await image(3000, 2000);
		const photo = await photos.save(itemId, original);

		const originalPath = path.join(dir, itemId, `${photo.id}.original.jpg`);
		const thumbPath = path.join(dir, itemId, `${photo.id}.thumb.jpg`);
		const mcpPath = path.join(dir, itemId, `${photo.id}.mcp.jpg`);
		expect(await fs.readFile(originalPath)).toEqual(original);

		const thumb = await sharp(thumbPath).metadata();
		expect(thumb.format).toBe('jpeg');
		expect(Math.max(thumb.width, thumb.height)).toBe(THUMB_SIZE);
		const mcp = await sharp(mcpPath).metadata();
		expect(mcp.format).toBe('jpeg');
		expect(Math.max(mcp.width, mcp.height)).toBe(MCP_SIZE);
		// The studio step crops a photo without a cutout to 3:4.
		expect(mcp.width / mcp.height).toBeCloseTo(0.75, 2);
		for (const [variant, size] of Object.entries(WEBP_SIZES)) {
			const webp = await sharp(path.join(dir, itemId, `${photo.id}.${variant}.webp`)).metadata();
			expect(webp.format).toBe('webp');
			expect(Math.max(webp.width, webp.height)).toBeLessThanOrEqual(size);
		}
	});

	it('keeps a PNG original with its extension and puts white under transparent parts', async () => {
		const itemId = addItem();
		const photo = await photos.save(itemId, await image(100, 80, 'png'));
		expect(await exists(path.join(dir, itemId, `${photo.id}.original.png`))).toBe(true);
		const mcp = await sharp(path.join(dir, itemId, `${photo.id}.mcp.jpg`))
			.raw()
			.toBuffer({ resolveWithObject: true });
		expect(mcp.info.channels).toBe(3);
		// Half-transparent red on white gives a light red, not a dark one.
		expect(mcp.data[1]).toBeGreaterThan(100);
	});

	it('does not enlarge a small image', async () => {
		const itemId = addItem();
		const photo = await photos.save(itemId, await image(120, 90));
		const thumb = await sharp(path.join(dir, itemId, `${photo.id}.thumb.jpg`)).metadata();
		const mcp = await sharp(path.join(dir, itemId, `${photo.id}.mcp.jpg`)).metadata();
		// Cropped to 3:4 from the centre, and no larger.
		expect([thumb.width, thumb.height]).toEqual([68, 90]);
		expect([mcp.width, mcp.height]).toEqual([68, 90]);
	});

	it('follows the EXIF orientation and strips the metadata', async () => {
		const itemId = addItem();
		const rotated = await sharp({
			create: { width: 600, height: 300, channels: 3, background: '#336699' }
		})
			.jpeg()
			.withMetadata({ orientation: 6 })
			.toBuffer();
		expect((await sharp(rotated).metadata()).orientation).toBe(6);

		const photo = await photos.save(itemId, rotated);
		const mcp = await sharp(path.join(dir, itemId, `${photo.id}.mcp.jpg`)).metadata();
		// 300 x 600 after the rotation, then cropped to 3:4 from the centre.
		expect([mcp.width, mcp.height]).toEqual([300, 400]);
		expect(mcp.orientation).toBeUndefined();
		expect(mcp.exif).toBeUndefined();
	});

	it('makes the first photo primary and moves the flag with makePrimary', async () => {
		const itemId = addItem();
		const first = await photos.save(itemId, await image(50, 50));
		const second = await photos.save(itemId, await image(50, 50));
		expect(first.isPrimary).toBe(true);
		expect(second.isPrimary).toBe(false);

		const third = await photos.save(itemId, await image(50, 50), { makePrimary: true });
		expect(third.isPrimary).toBe(true);
		const list = await photos.list(itemId);
		expect(list.map((photo) => [photo.id, photo.isPrimary])).toEqual([
			[third.id, true],
			[first.id, false],
			[second.id, false]
		]);
	});

	it('rejects bad input with the right error class', async () => {
		const itemId = addItem();
		await expect(photos.save(itemId, Buffer.alloc(0))).rejects.toBeInstanceOf(ValidationError);
		await expect(photos.save(itemId, Buffer.from('not a photo'))).rejects.toBeInstanceOf(
			ValidationError
		);
		await expect(photos.save(itemId, Buffer.alloc(MAX_UPLOAD_BYTES + 1))).rejects.toBeInstanceOf(
			ValidationError
		);
		const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
		await expect(photos.save(itemId, svg)).rejects.toBeInstanceOf(ValidationError);
		const jpeg = await image(40, 40);
		await expect(photos.save(itemId, jpeg.subarray(0, 200))).rejects.toBeInstanceOf(
			ValidationError
		);
		await expect(photos.save('unknown', jpeg)).rejects.toBeInstanceOf(NotFoundError);
		expect(await photos.list(itemId)).toEqual([]);
		expect(await fs.readdir(dir)).toEqual([]);
	});
});

describe('setPrimary and remove', () => {
	it('keep exactly one primary photo', async () => {
		const itemId = addItem();
		const a = await photos.save(itemId, await image(50, 50));
		const b = await photos.save(itemId, await image(50, 50));
		const c = await photos.save(itemId, await image(50, 50));
		const primaries = async () =>
			(await photos.list(itemId)).filter((photo) => photo.isPrimary).map((photo) => photo.id);

		expect((await photos.setPrimary(c.id)).isPrimary).toBe(true);
		expect(await primaries()).toEqual([c.id]);
		await photos.setPrimary(c.id);
		expect(await primaries()).toEqual([c.id]);

		await photos.remove(c.id);
		expect(await primaries()).toEqual([a.id]);
		await photos.remove(b.id);
		expect(await primaries()).toEqual([a.id]);
		await photos.remove(a.id);
		expect(await photos.list(itemId)).toEqual([]);
	});

	it('remove deletes every file and tolerates a missing file', async () => {
		const itemId = addItem();
		const photo = await photos.save(itemId, await image(50, 50));
		const files = (await fs.readdir(path.join(dir, itemId))).sort();
		expect(files).toEqual(
			[
				`${photo.id}.mcp.jpg`,
				`${photo.id}.original.jpg`,
				`${photo.id}.thumb.jpg`,
				`${photo.id}.sm.webp`,
				`${photo.id}.md.webp`,
				`${photo.id}.lg.webp`
			].sort()
		);
		await fs.rm(path.join(dir, itemId, `${photo.id}.thumb.jpg`));

		await photos.remove(photo.id);
		expect(await exists(path.join(dir, itemId))).toBe(false);
		expect(await photos.getFile(photo.id, 'original')).toBeNull();
	});

	it('throw NotFoundError for an unknown photo', async () => {
		await expect(photos.setPrimary('nope')).rejects.toBeInstanceOf(NotFoundError);
		await expect(photos.remove('nope')).rejects.toBeInstanceOf(NotFoundError);
	});
});

describe('getFile and readMcpJpeg', () => {
	it('getFile gives the path, the content type and the size', async () => {
		const itemId = addItem();
		const original = await image(64, 64, 'png');
		const photo = await photos.save(itemId, original);

		const file = await photos.getFile(photo.id, 'original');
		expect(file).toEqual({
			path: path.join(dir, itemId, `${photo.id}.original.png`),
			contentType: 'image/png',
			size: original.length
		});
		expect((await photos.getFile(photo.id, 'thumb'))?.contentType).toBe('image/jpeg');
		expect(await photos.getFile('unknown', 'thumb')).toBeNull();

		await fs.rm(path.join(dir, itemId, `${photo.id}.mcp.jpg`));
		expect(await photos.getFile(photo.id, 'mcp')).toBeNull();
	});

	it('readMcpJpeg gives the JPEG of the primary photo, or null', async () => {
		const itemId = addItem();
		expect(await photos.readMcpJpeg(itemId)).toBeNull();
		await photos.save(itemId, await image(80, 80, 'png'));
		const jpeg = await photos.readMcpJpeg(itemId);
		expect(jpeg?.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
		expect(await photos.readMcpJpeg('unknown')).toBeNull();
	});
});

describe('contactSheet', () => {
	async function itemsWithPhotos(count: number): Promise<string[]> {
		const ids: string[] = [];
		for (let index = 0; index < count; index++) {
			const id = addItem(`Item ${index + 1}`);
			const color = { r: (index * 50) % 256, g: (index * 90) % 256, b: 120 };
			await photos.save(id, await image(index % 2 ? 300 : 500, 400, 'jpeg', color));
			ids.push(id);
		}
		return ids;
	}

	it.each([
		[1, 1, 1],
		[5, 4, 2],
		[13, 5, 3],
		[20, 5, 4]
	])('lays out %i entries in %i columns and %i rows', async (count, columns, rows) => {
		const ids = await itemsWithPhotos(count);
		const sheet = await photos.contactSheet(
			ids.map((itemId, i) => ({ itemId, name: `Item ${i + 1}` }))
		);

		expect(sheet.columns).toBe(columns);
		expect(sheet.rows).toBe(rows);
		expect(sheet.cells).toHaveLength(count);
		expect(sheet.cells[0]).toEqual({
			position: 1,
			row: 1,
			column: 1,
			itemId: ids[0],
			name: 'Item 1',
			hasPhoto: true
		});
		const last = sheet.cells[count - 1];
		expect([last.position, last.row, last.column]).toEqual([
			count,
			rows,
			((count - 1) % columns) + 1
		]);

		const meta = await sharp(sheet.jpeg).metadata();
		expect(meta.format).toBe('jpeg');
		expect({ width: meta.width, height: meta.height }).toEqual(sheetSize(columns, rows));
		expect(Math.max(meta.width, meta.height)).toBeLessThanOrEqual(1600);
		expect(sheet.jpeg.length).toBeLessThan(1024 * 1024);
	});

	it('draws placeholders for items with no photo and handles odd names', async () => {
		const [withPhoto] = await itemsWithPhotos(1);
		const noPhoto = addItem('No photo');
		const missingFile = addItem('Lost file');
		const lost = await photos.save(missingFile, await image(60, 60));
		await fs.rm(path.join(dir, missingFile, `${lost.id}.mcp.jpg`));

		const sheet = await photos.contactSheet([
			{ itemId: withPhoto, name: 'Tee <&> "quoted"' },
			{ itemId: noPhoto, name: 'x'.repeat(200) },
			{ itemId: missingFile, name: 'Lost file' },
			{ itemId: 'unknown', name: 'Long name '.repeat(20) }
		]);
		expect(sheet.cells.map((cell) => cell.hasPhoto)).toEqual([true, false, false, false]);
		expect(sheet.cells[1].name).toBe('x'.repeat(200));
		expect((await sharp(sheet.jpeg).metadata()).width).toBe(sheetSize(4, 1).width);
	});

	it('rejects 0 and too many entries', async () => {
		await expect(photos.contactSheet([])).rejects.toBeInstanceOf(ValidationError);
		const many = Array.from({ length: CONTACT_SHEET_MAX_ITEMS + 1 }, (_, i) => ({
			itemId: `id${i}`,
			name: `Item ${i}`
		}));
		await expect(photos.contactSheet(many)).rejects.toBeInstanceOf(ValidationError);
	});
});

describe('owners', () => {
	it('a photo of another user acts as unknown', async () => {
		const itemId = addItem();
		const photo = await photos.save(itemId, await image(100, 100));
		const other = createPhotoService(db, dir, 'owner-b');
		await expect(other.save(itemId, await image(100, 100))).rejects.toBeInstanceOf(NotFoundError);
		expect(await other.list(itemId)).toEqual([]);
		expect(await other.getFile(photo.id, 'thumb')).toBeNull();
		expect(await other.readMcpJpeg(itemId)).toBeNull();
		await expect(other.setPrimary(photo.id)).rejects.toBeInstanceOf(NotFoundError);
		await expect(other.remove(photo.id)).rejects.toBeInstanceOf(NotFoundError);
		expect(await photos.list(itemId)).toHaveLength(1);
	});
});

describe('background removal', () => {
	/** A fake rembg: the left half of the image becomes transparent. */
	const fakeRemover = (calls: Buffer[] = []) => ({
		async remove(data: Buffer) {
			calls.push(data);
			const { width = 2, height = 2 } = await sharp(data).metadata();
			const mask = await sharp({
				create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
			})
				.composite([
					{
						input: await sharp({
							create: {
								width: Math.max(1, Math.floor(width / 2)),
								height,
								channels: 4,
								background: { r: 0, g: 0, b: 255, alpha: 1 }
							}
						})
							.png()
							.toBuffer(),
						left: Math.floor(width / 2),
						top: 0
					}
				])
				.png()
				.toBuffer();
			return mask;
		}
	});

	it('saves a cutout and makes the copies from it on the tile color', async () => {
		const calls: Buffer[] = [];
		const service = createPhotoService(db, dir, OWNER, { backgroundRemover: fakeRemover(calls) });
		const itemId = addItem();
		const photo = await service.save(itemId, await image(200, 100));
		expect(photo.hasCutout).toBe(true);
		expect(calls).toHaveLength(1);
		expect(await exists(path.join(dir, itemId, `${photo.id}.cutout.png`))).toBe(true);
		const thumb = await sharp(path.join(dir, itemId, `${photo.id}.thumb.jpg`))
			.raw()
			.toBuffer({ resolveWithObject: true });
		// The corner is outside the item, so it is the light tile color (#f3f1f7), not red.
		const [r, g, b] = thumb.data.subarray(0, 3);
		expect(Math.abs(r - 0xf3)).toBeLessThan(6);
		expect(Math.abs(g - 0xf1)).toBeLessThan(6);
		expect(Math.abs(b - 0xf7)).toBeLessThan(6);
		// The item (blue) fills the middle.
		const mid =
			(Math.floor(thumb.info.height / 2) * thumb.info.width + Math.floor(thumb.info.width / 2)) * 3;
		expect(thumb.data[mid + 2]).toBeGreaterThan(200);
		expect(thumb.data[mid]).toBeLessThan(60);
		// The WebP copy keeps the transparency.
		const sm = await sharp(path.join(dir, itemId, `${photo.id}.sm.webp`)).metadata();
		expect(sm.hasAlpha).toBe(true);
	});

	it('serves the old JPEG for a WebP size until the photo is made again', async () => {
		const itemId = addItem();
		const photo = await photos.save(itemId, await image(300, 400));
		await fs.rm(path.join(dir, itemId, `${photo.id}.sm.webp`));
		await fs.rm(path.join(dir, itemId, `${photo.id}.md.webp`));
		expect((await photos.getFile(photo.id, 'sm'))?.path).toMatch(/\.thumb\.jpg$/);
		expect((await photos.getFile(photo.id, 'md'))?.path).toMatch(/\.mcp\.jpg$/);
		expect((await photos.getFile(photo.id, 'lg'))?.path).toMatch(/\.lg\.webp$/);
	});

	it('rebuildStalePhotos makes the copies of older photos again, and only once', async () => {
		const itemId = addItem();
		const first = await photos.save(itemId, await image(300, 400));
		const second = await photos.save(itemId, await image(300, 400));
		const broken = await photos.save(itemId, await image(300, 400));
		db.update(photoTable).set({ studioVersion: 0 }).run();
		await fs.rm(path.join(dir, itemId, `${first.id}.sm.webp`));
		await fs.rm(path.join(dir, itemId, `${broken.id}.original.jpg`));

		const quiet = console.error;
		const errors: unknown[] = [];
		console.error = (...args: unknown[]) => errors.push(args);
		try {
			expect(await rebuildStalePhotos(db, dir, 2)).toBe(2);
			expect(await rebuildStalePhotos(db, dir, 2)).toBe(1);
			expect(await rebuildStalePhotos(db, dir, 2)).toBe(0);
		} finally {
			console.error = quiet;
		}
		expect(errors).toHaveLength(1);
		expect(await exists(path.join(dir, itemId, `${first.id}.sm.webp`))).toBe(true);
		const versions = db.select({ v: photoTable.studioVersion }).from(photoTable).all();
		expect(versions.every((row) => row.v === STUDIO_VERSION)).toBe(true);
		expect(second.id).toBeTruthy();
	});

	it('keeps the background when the remover fails or the caller says no', async () => {
		const failing = { remove: () => Promise.reject(new Error('rembg is down')) };
		const service = createPhotoService(db, dir, OWNER, { backgroundRemover: failing });
		const itemId = addItem();
		const quiet = console.error;
		console.error = () => undefined;
		try {
			expect((await service.save(itemId, await image(100, 100))).hasCutout).toBe(false);
		} finally {
			console.error = quiet;
		}
		const calls: Buffer[] = [];
		const working = createPhotoService(db, dir, OWNER, { backgroundRemover: fakeRemover(calls) });
		const kept = await working.save(itemId, await image(100, 100), { removeBackground: false });
		expect(kept.hasCutout).toBe(false);
		expect(calls).toHaveLength(0);
	});

	it('removeBackground and restoreBackground switch the copies and keep the original', async () => {
		const service = createPhotoService(db, dir, OWNER, { backgroundRemover: fakeRemover() });
		const itemId = addItem();
		const original = await image(200, 100);
		const photo = await service.save(itemId, original, { removeBackground: false });
		const thumbPath = path.join(dir, itemId, `${photo.id}.thumb.jpg`);
		const before = await fs.readFile(thumbPath);

		const cut = await service.removeBackground(photo.id);
		expect(cut.hasCutout).toBe(true);
		expect(await fs.readFile(thumbPath)).not.toEqual(before);

		const back = await service.restoreBackground(photo.id);
		expect(back.hasCutout).toBe(false);
		expect(await exists(path.join(dir, itemId, `${photo.id}.cutout.png`))).toBe(false);
		expect(await fs.readFile(path.join(dir, itemId, `${photo.id}.original.jpg`))).toEqual(original);
		expect((await service.list(itemId))[0].hasCutout).toBe(false);
	});

	it('removeBackground needs a remover', async () => {
		const itemId = addItem();
		const photo = await photos.save(itemId, await image(100, 100));
		expect(photos.canRemoveBackground()).toBe(false);
		await expect(photos.removeBackground(photo.id)).rejects.toBeInstanceOf(ValidationError);
	});

	it('remove deletes the cutout too', async () => {
		const service = createPhotoService(db, dir, OWNER, { backgroundRemover: fakeRemover() });
		const itemId = addItem();
		const photo = await service.save(itemId, await image(100, 100));
		await service.remove(photo.id);
		expect(await exists(path.join(dir, itemId))).toBe(false);
	});
});

describe('saveFromUrl', () => {
	it('saves the bytes that the fetcher gives', async () => {
		const bytes = await image(120, 80);
		const urls: string[] = [];
		const service = createPhotoService(db, dir, OWNER, {
			fetchImage: (url) => {
				urls.push(url);
				return Promise.resolve(bytes);
			}
		});
		const itemId = addItem();
		const photo = await service.saveFromUrl(itemId, 'https://shop.example.com/boot.jpg');
		expect(urls).toEqual(['https://shop.example.com/boot.jpg']);
		expect(photo.isPrimary).toBe(true);
		expect(await fs.readFile(path.join(dir, itemId, `${photo.id}.original.jpg`))).toEqual(bytes);
	});

	it('does not fetch for an unknown item', async () => {
		let called = false;
		const service = createPhotoService(db, dir, OWNER, {
			fetchImage: () => {
				called = true;
				return Promise.resolve(Buffer.alloc(0));
			}
		});
		await expect(service.saveFromUrl('NOPE', 'https://x.example.com/a.jpg')).rejects.toBeInstanceOf(
			NotFoundError
		);
		expect(called).toBe(false);
	});
});
