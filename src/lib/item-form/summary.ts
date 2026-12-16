// The one-line summaries on the closed sections of the edit form, and the photo check of quick
// add. Plain functions, client safe.

import { colorLabel } from '../shared/colors';
import { formatSize, isSizeSystem, isSizeWidth } from '../shared/sizes';
import { styleLabel, type StyleSpec } from '../shared/styles';
import type { StyleState } from './style-picker';

/** "Medium wash", "Black / White", or null when no color is set. */
export function colorSummary(color: string, colorSecondary: string): string | null {
	const parts = [color, colorSecondary].filter((value) => value !== '').map(colorLabel);
	return parts.length > 0 ? parts.join(' / ') : null;
}

/**
 * The size and the style values that are set, in form order, for example
 * "32×30 · Straight · High · Full". At most `max` parts. Null when nothing is set.
 */
export function fitSummary(
	size: { sizeSystem: string; size: string; sizeWidth: string },
	style: StyleState,
	specs: readonly StyleSpec[],
	fitNotes = '',
	max = 4
): string | null {
	const sizeText = isSizeSystem(size.sizeSystem)
		? formatSize({
				sizeSystem: size.sizeSystem,
				size: size.size || null,
				sizeWidth: isSizeWidth(size.sizeWidth) ? size.sizeWidth : null
			})
		: null;
	const styles = specs.flatMap((spec) => {
		const value = style[spec.field].trim();
		if (value === '') return [];
		const label = styleLabel(spec.field, value);
		if (label === null) return [];
		return [spec.field === 'inseam' ? `${label} inseam` : label];
	});
	const parts = [sizeText, ...styles].filter((part): part is string => Boolean(part));
	if (parts.length === 0 && fitNotes.trim() !== '') return 'Fit notes';
	return parts.length > 0 ? parts.slice(0, max).join(' · ') : null;
}

/** Brand and model, the quantity when more than one, and the count of tags. */
export function moreSummary(values: {
	brand: string;
	model: string;
	quantity: number;
	unitLabel: string;
	tags: string;
	notes: string;
	acquiredOn: string;
}): string | null {
	const tagCount = values.tags
		.split(',')
		.map((tag) => tag.trim())
		.filter(Boolean).length;
	const parts = [
		[values.brand.trim(), values.model.trim()].filter(Boolean).join(' '),
		values.quantity > 1 ? `${values.quantity} ${values.unitLabel.toLowerCase()}` : '',
		tagCount === 1 ? '1 tag' : tagCount > 1 ? `${tagCount} tags` : '',
		values.notes.trim() !== '' ? 'Notes' : '',
		values.acquiredOn !== '' && tagCount === 0 && values.notes.trim() === '' ? 'Acquired date' : ''
	].filter(Boolean);
	return parts.length > 0 ? parts.join(' · ') : null;
}

/** How many of the optional values of quick add are filled: "More details · 2 filled". */
export function filledCount(values: readonly (string | boolean | null | undefined)[]): number {
	return values.filter((value) =>
		typeof value === 'string' ? value.trim() !== '' : Boolean(value)
	).length;
}

/** The photo types that the server reads (src/lib/server/photos/image.ts). */
const PHOTO_SIGNATURES: { test: (head: Uint8Array) => boolean }[] = [
	{ test: (h) => h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff }, // JPEG
	{ test: (h) => h[0] === 0x89 && h[1] === 0x50 && h[2] === 0x4e && h[3] === 0x47 }, // PNG
	{ test: (h) => ascii(h, 0, 4) === 'GIF8' }, // GIF
	{ test: (h) => ascii(h, 0, 4) === 'RIFF' && ascii(h, 8, 12) === 'WEBP' }, // WebP
	{ test: (h) => ascii(h, 0, 4) === 'II*\0' || ascii(h, 0, 4) === 'MM\0*' }, // TIFF
	{ test: (h) => ascii(h, 4, 8) === 'ftyp' } // HEIC, HEIF, AVIF
];

function ascii(bytes: Uint8Array, from: number, to: number): string {
	return String.fromCharCode(...bytes.slice(from, to));
}

export const PHOTO_UNREADABLE =
	'This file is not a photo that fitcheck can read. Take the photo again, or pick a JPEG, PNG or WebP file.';

/** Null when the first bytes of a file are a photo type that the server reads, else the message. */
export function photoIssue(head: Uint8Array): string | null {
	return PHOTO_SIGNATURES.some((signature) => signature.test(head)) ? null : PHOTO_UNREADABLE;
}

/** Reads the first bytes of a file and checks them (photoIssue). */
export async function checkPhotoFile(file: Blob): Promise<string | null> {
	if (file.size === 0) return PHOTO_UNREADABLE;
	const head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
	return photoIssue(head);
}
