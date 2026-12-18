// The studio step: makes one clean image of a photo for the UI and for Claude.
//
// With a cutout: drop stray bits of the mask, correct color and exposure from the background
// of the original, crop to the item, centre it on a 3:4 canvas and draw a soft shadow under it.
// The result is a transparent PNG, so the UI can show it on the tile color of each theme.
//
// Without a cutout: correct color and exposure from the border of the image and crop it to 3:4
// from the centre. No shadow and no transparency.
//
// See docs/work-packages/H-photo-studio.md.

import sharp, { type Sharp } from 'sharp';

/** Bump this when the output of makeStudio changes. Older photos are then made again. */
export const STUDIO_VERSION = 2;

/** The canvas of a studio image (3:4). */
export const STUDIO_WIDTH = 1600;
export const STUDIO_HEIGHT = 2133;
/** The share of the canvas that the item fills on its limiting side. */
export const STUDIO_FILL = 0.86;

/** Light tile color. The JPEG copies (thumb, mcp) and the contact sheet use it. */
export const TILE_LIGHT = '#f3f1f7';
const SHADOW_COLOR = { r: 0x1e, g: 0x1e, b: 0x2e };
const SHADOW_OPACITY = 0.22;
const SHADOW_SIGMA = 32;
const SHADOW_OFFSET = 25;

/** Side of the copy that the mask clean-up works on. */
const MASK_SIZE = 512;
/** A part of the mask is kept when it is at least this share of the largest part. */
const KEEP_PART_SHARE = 0.03;
/**
 * Alpha from this up is solid: the item itself. rembg leaves some background as a haze of
 * alpha 128–250 next to the item (bedding, a wall). Only solid pixels make the item.
 */
const SOLID_ALPHA = 245;
/** The soft edge kept around the item, in px of the mask copy (about 0.6%). */
const SOFT_EDGE = 3;
/**
 * Solid lines thinner than 2 × this + 1 px (in the mask copy) that reach the edge of the
 * photo are background: a door frame, a rail. A hanger is thin too, but it stays inside.
 */
const THIN_RADIUS = 4;
/** Alpha from this up, under SOLID_ALPHA, is soft: a hanger, sheer fabric, or haze. */
const SOFT_ALPHA = 128;
/**
 * A soft part that touches the item is kept when it is at most this share of the item: a
 * hanger is small, the haze of a bed or a wall is large.
 */
const SOFT_PART_SHARE = 0.05;
/** Alpha under this is background, for the color reference. */
const BACKGROUND_ALPHA = 8;
/** Below this share of reference pixels, the color step is skipped. */
const MIN_REFERENCE_SHARE = 0.05;
/** The border of a photo without a cutout that is the color reference. */
const BORDER_SHARE = 0.08;

const GAIN_MIN = 0.85;
const GAIN_MAX = 1.15;
const EXPOSURE_TARGET = 215;
const EXPOSURE_MAX = 1.45;
const SATURATION = 1.06;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export interface ColorCorrection {
	/** Multipliers for R, G and B, with the exposure included. */
	gains: [number, number, number];
	/** False when there was too little reference: the gains are then 1. */
	applied: boolean;
}

/**
 * The correction that makes the average of the reference pixels neutral and bright. `rgb` is
 * raw RGB data, `isReference(i)` says if pixel i is part of the reference.
 */
export function colorCorrection(
	rgb: Uint8Array,
	pixels: number,
	isReference: (index: number) => boolean
): ColorCorrection {
	let r = 0;
	let g = 0;
	let b = 0;
	let count = 0;
	for (let i = 0; i < pixels; i++) {
		if (!isReference(i)) continue;
		r += rgb[i * 3];
		g += rgb[i * 3 + 1];
		b += rgb[i * 3 + 2];
		count++;
	}
	if (count < pixels * MIN_REFERENCE_SHARE || count === 0) {
		return { gains: [1, 1, 1], applied: false };
	}
	r /= count;
	g /= count;
	b /= count;
	const mean = (r + g + b) / 3;
	if (mean <= 0) return { gains: [1, 1, 1], applied: false };
	const exposure = clamp(EXPOSURE_TARGET / mean, 1, EXPOSURE_MAX);
	const gain = (channel: number) =>
		channel <= 0 ? exposure : clamp(mean / channel, GAIN_MIN, GAIN_MAX) * exposure;
	return { gains: [gain(r), gain(g), gain(b)], applied: true };
}

/**
 * Keeps the largest connected part of a mask and every part of at least KEEP_PART_SHARE of its
 * size. `mask` holds 1 for set pixels. Returns a new mask with 1 for kept pixels.
 */
export function keepMainParts(mask: Uint8Array, width: number, height: number): Uint8Array {
	const { labels, sizes } = labelParts(mask, width, height);
	const largest = Math.max(0, ...sizes);
	const keep = sizes.map((size) => size > 0 && size >= largest * KEEP_PART_SHARE);
	return mask.map((_, i) => (labels[i] && keep[labels[i]] ? 1 : 0));
}

/** Labels the 8-connected parts of a mask. Label 0 is unset. `sizes[label]` is its size. */
function labelParts(
	mask: Uint8Array,
	width: number,
	height: number
): { labels: Int32Array; sizes: number[] } {
	const labels = new Int32Array(width * height);
	const sizes: number[] = [0];
	const stack: number[] = [];
	for (let start = 0; start < mask.length; start++) {
		if (!mask[start] || labels[start]) continue;
		const label = sizes.length;
		let size = 0;
		labels[start] = label;
		stack.push(start);
		while (stack.length) {
			const index = stack.pop()!;
			size++;
			const x = index % width;
			const y = (index - x) / width;
			for (let dy = -1; dy <= 1; dy++) {
				const ny = y + dy;
				if (ny < 0 || ny >= height) continue;
				for (let dx = -1; dx <= 1; dx++) {
					const nx = x + dx;
					if ((dx === 0 && dy === 0) || nx < 0 || nx >= width) continue;
					const next = ny * width + nx;
					if (mask[next] && !labels[next]) {
						labels[next] = label;
						stack.push(next);
					}
				}
			}
		}
		sizes.push(size);
	}
	return { labels, sizes };
}

/** Sets the unset pixels that the border cannot reach: the holes inside a part. */
export function fillHoles(mask: Uint8Array, width: number, height: number): Uint8Array {
	const outside = new Uint8Array(mask.length);
	const stack: number[] = [];
	const seed = (index: number) => {
		if (!mask[index] && !outside[index]) {
			outside[index] = 1;
			stack.push(index);
		}
	};
	for (let x = 0; x < width; x++) {
		seed(x);
		seed((height - 1) * width + x);
	}
	for (let y = 0; y < height; y++) {
		seed(y * width);
		seed(y * width + width - 1);
	}
	while (stack.length) {
		const index = stack.pop()!;
		const x = index % width;
		const y = (index - x) / width;
		if (x > 0) seed(index - 1);
		if (x < width - 1) seed(index + 1);
		if (y > 0) seed(index - width);
		if (y < height - 1) seed(index + width);
	}
	return outside.map((value) => (value ? 0 : 1));
}

/**
 * The item in an alpha mask (one byte per pixel), as 1 for item pixels:
 * 1. The solid pixels, without thin lines that reach the edge of the photo (a door frame).
 * 2. The largest solid part, and every solid part of KEEP_PART_SHARE of it.
 * 3. The holes inside it, so a slightly see-through patch stays.
 * 4. The soft parts that touch it and are small (a hanger). Large ones are haze.
 */
export function itemMask(alpha: Uint8Array, width: number, height: number): Uint8Array {
	let solid: Uint8Array = alpha.map((value) => (value >= SOLID_ALPHA ? 1 : 0));
	solid = dropThinEdgeLines(solid, width, height, THIN_RADIUS);
	const core = fillHoles(keepMainParts(solid, width, height), width, height);
	let coreSize = 0;
	for (const value of core) coreSize += value;
	if (coreSize === 0) return core;

	let soft: Uint8Array = alpha.map((value, i) => (value >= SOFT_ALPHA && !core[i] ? 1 : 0));
	soft = dropThinEdgeLines(soft, width, height, THIN_RADIUS);
	const { labels, sizes } = labelParts(soft, width, height);
	const touching = new Set<number>();
	const near = dilate(core, width, height, 1);
	for (let i = 0; i < labels.length; i++) if (labels[i] && near[i]) touching.add(labels[i]);
	const out = core.slice();
	for (let i = 0; i < labels.length; i++) {
		const label = labels[i];
		if (label && touching.has(label) && sizes[label] <= coreSize * SOFT_PART_SHARE) out[i] = 1;
	}
	return out;
}

/**
 * Grows a mask by `radius` pixels (a square). Two passes: along the rows, then along the
 * columns. Each pass sweeps both ways and tracks the distance to the last set pixel.
 */
export function dilate(
	mask: Uint8Array,
	width: number,
	height: number,
	radius: number
): Uint8Array {
	const pass = (
		input: Uint8Array,
		lines: number,
		length: number,
		at: (line: number, step: number) => number
	) => {
		const output = new Uint8Array(input.length);
		for (let line = 0; line < lines; line++) {
			let since = Infinity;
			for (let step = 0; step < length; step++) {
				since = input[at(line, step)] ? 0 : since + 1;
				if (since <= radius) output[at(line, step)] = 1;
			}
			since = Infinity;
			for (let step = length - 1; step >= 0; step--) {
				since = input[at(line, step)] ? 0 : since + 1;
				if (since <= radius) output[at(line, step)] = 1;
			}
		}
		return output;
	};
	const rows = pass(mask, height, width, (y, x) => y * width + x);
	return pass(rows, width, height, (x, y) => y * width + x);
}

/** Shrinks a mask by `radius` pixels (a square). Outside the image counts as set. */
function erode(mask: Uint8Array, width: number, height: number, radius: number): Uint8Array {
	const inverse = mask.map((value) => (value ? 0 : 1));
	return dilate(inverse, width, height, radius).map((value) => (value ? 0 : 1));
}

/**
 * Removes thin lines that reach the edge of the image: the pixels of `mask` that an opening
 * with `radius` removes, and that connect to the border through such pixels.
 */
export function dropThinEdgeLines(
	mask: Uint8Array,
	width: number,
	height: number,
	radius: number
): Uint8Array {
	const thick = dilate(erode(mask, width, height, radius), width, height, radius);
	const thin = mask.map((value, i) => (value && !thick[i] ? 1 : 0));
	const out = mask.slice();
	const stack: number[] = [];
	const seed = (index: number) => {
		if (thin[index] && out[index]) {
			out[index] = 0;
			stack.push(index);
		}
	};
	for (let x = 0; x < width; x++) {
		seed(x);
		seed((height - 1) * width + x);
	}
	for (let y = 0; y < height; y++) {
		seed(y * width);
		seed(y * width + width - 1);
	}
	while (stack.length) {
		const index = stack.pop()!;
		const x = index % width;
		const y = (index - x) / width;
		for (let dy = -1; dy <= 1; dy++) {
			const ny = y + dy;
			if (ny < 0 || ny >= height) continue;
			for (let dx = -1; dx <= 1; dx++) {
				const nx = x + dx;
				if (nx >= 0 && nx < width) seed(ny * width + nx);
			}
		}
	}
	return out;
}

/**
 * The box of a placed item: fits inside STUDIO_FILL of the canvas, centred. A small item is
 * enlarged, so every item fills its tile the same way.
 */
export function placement(
	width: number,
	height: number
): { width: number; height: number; left: number; top: number } {
	const scale = Math.min(
		(STUDIO_WIDTH * STUDIO_FILL) / width,
		(STUDIO_HEIGHT * STUDIO_FILL) / height
	);
	const w = Math.max(1, Math.round(width * scale));
	const h = Math.max(1, Math.round(height * scale));
	return {
		width: w,
		height: h,
		left: Math.round((STUDIO_WIDTH - w) / 2),
		top: Math.round((STUDIO_HEIGHT - h) / 2)
	};
}

function applyColor(image: Sharp, correction: ColorCorrection): Sharp {
	if (!correction.applied) return image;
	return image.linear(correction.gains, [0, 0, 0]).modulate({ saturation: SATURATION });
}

/** The studio image of a photo without a cutout: color corrected, cropped to 3:4. JPEG-ready. */
async function studioWithoutCutout(original: Buffer): Promise<Buffer> {
	const base = await sharp(original, { failOn: 'error' }).rotate().toBuffer();
	const small = await sharp(base).resize(300, 400, { fit: 'fill' }).removeAlpha().raw().toBuffer();
	const bx = Math.round(300 * BORDER_SHARE);
	const by = Math.round(400 * BORDER_SHARE);
	const correction = colorCorrection(small, 300 * 400, (i) => {
		const x = i % 300;
		const y = (i - x) / 300;
		return x < bx || x >= 300 - bx || y < by || y >= 400 - by;
	});
	const meta = await sharp(base).metadata();
	const width = meta.width ?? STUDIO_WIDTH;
	const height = meta.height ?? STUDIO_HEIGHT;
	// The largest 3:4 box from the centre, then no larger than the canvas.
	const cropWidth = Math.min(width, Math.round((height * 3) / 4));
	const cropHeight = Math.min(height, Math.round((cropWidth * 4) / 3));
	const scale = Math.min(STUDIO_WIDTH / cropWidth, STUDIO_HEIGHT / cropHeight, 1);
	const cropped = sharp(base)
		.flatten({ background: TILE_LIGHT })
		.extract({
			left: Math.floor((width - cropWidth) / 2),
			top: Math.floor((height - cropHeight) / 2),
			width: cropWidth,
			height: cropHeight
		})
		.resize(Math.round(cropWidth * scale), Math.round(cropHeight * scale));
	const corrected = applyColor(sharp(await cropped.toBuffer()), correction);
	return corrected.png().toBuffer();
}

/**
 * Makes the studio image of a photo. `original` is the upload. `cutout` is its background
 * removed (same size, after the EXIF orientation), or null. Returns a PNG: transparent with a
 * shadow on a STUDIO_WIDTH x STUDIO_HEIGHT canvas when there is a cutout, else an opaque 3:4
 * image. A cutout with nothing left after the clean-up is handled as no cutout.
 */
export async function makeStudio(original: Buffer, cutout: Buffer | null): Promise<Buffer> {
	if (!cutout) return studioWithoutCutout(original);

	const full = sharp(cutout, { failOn: 'error' }).ensureAlpha();
	const meta = await full.metadata();
	const width = meta.width;
	const height = meta.height;

	// 1. Clean the mask on a small copy.
	const maskScale = Math.min(1, MASK_SIZE / Math.max(width, height));
	const mw = Math.max(1, Math.round(width * maskScale));
	const mh = Math.max(1, Math.round(height * maskScale));
	const smallAlpha = await sharp(cutout)
		.ensureAlpha()
		.extractChannel(3)
		.resize(mw, mh, { fit: 'fill' })
		.raw()
		.toBuffer();
	const kept = itemMask(smallAlpha, mw, mh);
	let any = false;
	let minX = mw;
	let minY = mh;
	let maxX = -1;
	let maxY = -1;
	for (let i = 0; i < kept.length; i++) {
		if (!kept[i]) continue;
		any = true;
		const x = i % mw;
		const y = (i - x) / mw;
		if (x < minX) minX = x;
		if (x > maxX) maxX = x;
		if (y < minY) minY = y;
		if (y > maxY) maxY = y;
	}
	if (!any) return studioWithoutCutout(original);
	const keep = dilate(kept, mw, mh, SOFT_EDGE);

	// 2. Color reference: the original where the cleaned alpha is background.
	const refAlpha = await sharp(cutout)
		.ensureAlpha()
		.extractChannel(3)
		.resize(300, 400, { fit: 'fill' })
		.raw()
		.toBuffer();
	const keepSmall = await sharp(Buffer.from(keep.map((v) => v * 255)), {
		raw: { width: mw, height: mh, channels: 1 }
	})
		.resize(300, 400, { fit: 'fill', kernel: 'nearest' })
		.extractChannel(0)
		.raw()
		.toBuffer();
	const refRgb = await sharp(original)
		.rotate()
		.resize(300, 400, { fit: 'fill' })
		.removeAlpha()
		.raw()
		.toBuffer();
	const correction = colorCorrection(
		refRgb,
		300 * 400,
		(i) => refAlpha[i] < BACKGROUND_ALPHA || keepSmall[i] === 0
	);

	// 3. Crop to the kept parts, with a small margin for the soft edge.
	const margin = SOFT_EDGE + 1;
	const left = clamp(Math.floor((minX - margin) / maskScale), 0, width - 1);
	const top = clamp(Math.floor((minY - margin) / maskScale), 0, height - 1);
	const right = clamp(Math.ceil((maxX + 1 + margin) / maskScale), left + 1, width);
	const bottom = clamp(Math.ceil((maxY + 1 + margin) / maskScale), top + 1, height);
	const box = { left, top, width: right - left, height: bottom - top };

	// Apply the kept mask at full size, inside the box.
	const region = await sharp(cutout).ensureAlpha().extract(box).raw().toBuffer();
	const keepRegion = await sharp(Buffer.from(keep.map((v) => v * 255)), {
		raw: { width: mw, height: mh, channels: 1 }
	})
		.resize(width, height, { fit: 'fill', kernel: 'nearest' })
		.extract(box)
		.extractChannel(0)
		.raw()
		.toBuffer();
	for (let i = 0; i < keepRegion.length; i++) {
		if (keepRegion[i] === 0) region[i * 4 + 3] = 0;
	}
	// Trim again: the dropped parts may have set the box.
	const masked = await sharp(region, { raw: { width: box.width, height: box.height, channels: 4 } })
		.png()
		.toBuffer();
	const trimmed = await sharp(masked)
		.trim({ threshold: 1 })
		.png()
		.toBuffer({ resolveWithObject: true })
		.catch(() => ({
			data: masked,
			info: { width: box.width, height: box.height }
		}));

	// 4. Color, then place.
	const spot = placement(trimmed.info.width, trimmed.info.height);
	const trimmedAlpha = await sharp(trimmed.data)
		.extractChannel(3)
		.resize(spot.width, spot.height, { fit: 'fill' })
		.toBuffer();
	const colored = applyColor(
		sharp(trimmed.data).removeAlpha().resize(spot.width, spot.height, { fit: 'fill' }),
		correction
	);
	const item = await sharp(await colored.toBuffer())
		.joinChannel(trimmedAlpha)
		.png()
		.toBuffer();

	// 5. Shadow: the alpha, dimmed and blurred, a bit lower. The canvas pads it for the blur.
	const pad = SHADOW_SIGMA * 3;
	const shadowAlpha = await sharp(trimmedAlpha)
		.extend({ top: pad, bottom: pad, left: pad, right: pad, background: '#000000' })
		.linear(SHADOW_OPACITY, 0)
		.blur(SHADOW_SIGMA)
		.extractChannel(0)
		.toBuffer();
	const shadow = await sharp({
		create: {
			width: spot.width + pad * 2,
			height: spot.height + pad * 2,
			channels: 3,
			background: SHADOW_COLOR
		}
	})
		.joinChannel(shadowAlpha)
		.png()
		.toBuffer();

	return sharp({
		create: {
			width: STUDIO_WIDTH,
			height: STUDIO_HEIGHT,
			channels: 4,
			background: { r: 0, g: 0, b: 0, alpha: 0 }
		}
	})
		.composite([
			{ input: shadow, left: spot.left - pad, top: spot.top - pad + SHADOW_OFFSET },
			{ input: item, left: spot.left, top: spot.top }
		])
		.png()
		.toBuffer();
}
