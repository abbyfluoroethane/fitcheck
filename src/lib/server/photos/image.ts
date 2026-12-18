// Image work for the photo service: check an upload and make the JPEG copies.

import sharp, { type Metadata } from 'sharp';
import { ValidationError } from '../errors';

/** The upload formats that the service keeps, with the file extension and content type. */
const FORMATS: Record<string, { ext: string; contentType: string }> = {
	jpeg: { ext: 'jpg', contentType: 'image/jpeg' },
	png: { ext: 'png', contentType: 'image/png' },
	webp: { ext: 'webp', contentType: 'image/webp' },
	gif: { ext: 'gif', contentType: 'image/gif' },
	tiff: { ext: 'tif', contentType: 'image/tiff' },
	// Kept for a sharp build with an HEVC decoder. The prebuilt sharp reads AVIF only, so it
	// refuses iPhone HEIC files. iOS Safari sends JPEG for accept="image/*".
	heic: { ext: 'heic', contentType: 'image/heic' },
	avif: { ext: 'avif', contentType: 'image/avif' }
};

const CONTENT_TYPES: Record<string, string> = Object.fromEntries(
	Object.values(FORMATS).map((format) => [format.ext, format.contentType])
);

/** The content type for a file extension (no dot). */
export function contentTypeForExt(ext: string): string {
	return CONTENT_TYPES[ext.toLowerCase()] ?? 'application/octet-stream';
}

function notAnImage(): ValidationError {
	return new ValidationError([
		{
			path: 'photo',
			message: 'The file is not a photo that fitcheck can read. Use a JPEG, PNG or WebP file.'
		}
	]);
}

/**
 * Finds the format of an upload. Throws ValidationError when sharp cannot read it, or when it
 * is a format that the service does not keep (for example SVG or PDF).
 */
export async function detectFormat(data: Buffer): Promise<{ ext: string; contentType: string }> {
	let metadata: Metadata;
	try {
		metadata = await sharp(data, { failOn: 'error' }).metadata();
	} catch {
		throw notAnImage();
	}
	let key: string = metadata.format;
	// sharp reports HEIC and AVIF both as heif. The compression tells them apart.
	if (key === 'heif') key = metadata.compression === 'av1' ? 'avif' : 'heic';
	const format = FORMATS[key];
	if (!format) throw notAnImage();
	return format;
}

/**
 * Makes a JPEG copy that fits inside `size` x `size`. It follows the EXIF orientation, does not
 * enlarge a small image, puts `background` (default white) under transparent parts and carries
 * no metadata. Throws ValidationError when sharp cannot decode the image.
 */
export async function makeJpegCopy(
	data: Buffer,
	size: number,
	quality: number,
	background = '#ffffff'
): Promise<Buffer> {
	try {
		return await sharp(data, { failOn: 'error' })
			.rotate()
			.resize(size, size, { fit: 'inside', withoutEnlargement: true })
			.flatten({ background })
			.jpeg({ quality, mozjpeg: true })
			.toBuffer();
	} catch {
		throw notAnImage();
	}
}

/**
 * Makes a WebP copy that fits inside `size` x `size` and keeps the transparency. It does not
 * enlarge a small image and carries no metadata.
 */
export async function makeWebpCopy(data: Buffer, size: number, quality: number): Promise<Buffer> {
	try {
		return await sharp(data, { failOn: 'error' })
			.resize(size, size, { fit: 'inside', withoutEnlargement: true })
			.webp({ quality, alphaQuality: 90, effort: 4 })
			.toBuffer();
	} catch {
		throw notAnImage();
	}
}
