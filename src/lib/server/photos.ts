// The photo service. It owns the photo files and all writes to the photo table.
// The web UI and the MCP tools call ONLY this service for photos.
//
// Work package B implements createPhotoService. The interface is frozen: a change to it needs
// a note in the builder's report.
//
// File layout under PHOTOS_DIR (paths in the database are relative to PHOTOS_DIR):
//   <itemId>/<photoId>.original.<ext>   the upload, unchanged
//   <itemId>/<photoId>.thumb.jpg        longest side THUMB_SIZE px
//   <itemId>/<photoId>.mcp.jpg          longest side MCP_SIZE px

import type { Photo, PhotoVariant } from '../shared/types';
import type { Db } from './db';
import { NotImplementedError } from './errors';

export const THUMB_SIZE = 400;
export const MCP_SIZE = 1024;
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
	save(itemId: string, data: Buffer, options?: { makePrimary?: boolean }): Promise<Photo>;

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

/** Makes the photo service on a database and a photo directory. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function createPhotoService(db: Db, photosDir: string): PhotoService {
	const stub = (name: string) => () => Promise.reject(new NotImplementedError(`photos.${name}`));
	return {
		save: stub('save'),
		list: stub('list'),
		setPrimary: stub('setPrimary'),
		remove: stub('remove'),
		getFile: stub('getFile'),
		readMcpJpeg: stub('readMcpJpeg'),
		contactSheet: stub('contactSheet')
	};
}
