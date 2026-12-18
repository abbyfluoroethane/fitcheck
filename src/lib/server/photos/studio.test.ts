import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
	STUDIO_FILL,
	STUDIO_HEIGHT,
	STUDIO_WIDTH,
	colorCorrection,
	itemMask,
	keepMainParts,
	makeStudio,
	placement
} from './studio';

/** A raw RGB buffer of `pixels` pixels of one color. */
function solid(pixels: number, [r, g, b]: [number, number, number]): Uint8Array {
	const data = new Uint8Array(pixels * 3);
	for (let i = 0; i < pixels; i++) data.set([r, g, b], i * 3);
	return data;
}

/** A photo: `background` everywhere, with a `fg` rectangle. And its cutout: only the rectangle. */
async function photoWithCutout(
	width: number,
	height: number,
	rect: { left: number; top: number; width: number; height: number },
	background = { r: 230, g: 200, b: 170 },
	fg = { r: 40, g: 40, b: 200 },
	extra?: { left: number; top: number; width: number; height: number }
) {
	const block = (w: number, h: number, alpha = 1) =>
		sharp({ create: { width: w, height: h, channels: 4, background: { ...fg, alpha } } })
			.png()
			.toBuffer();
	const parts = [{ input: await block(rect.width, rect.height), left: rect.left, top: rect.top }];
	if (extra)
		parts.push({ input: await block(extra.width, extra.height), left: extra.left, top: extra.top });
	const original = await sharp({ create: { width, height, channels: 3, background } })
		.composite(parts)
		.jpeg()
		.toBuffer();
	const cutout = await sharp({
		create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
	})
		.composite(parts)
		.png()
		.toBuffer();
	return { original, cutout };
}

describe('colorCorrection', () => {
	it('makes a warm background neutral: blue gets the larger gain', () => {
		const { gains, applied } = colorCorrection(solid(100, [220, 200, 170]), 100, () => true);
		expect(applied).toBe(true);
		expect(gains[2]).toBeGreaterThan(gains[0]);
		expect(gains[2]).toBeGreaterThan(1);
	});

	it('clamps each channel gain to 0.85–1.15 before the exposure', () => {
		// mean 200, exposure 215/200. Blue alone would need 200/100 = 2.
		const { gains } = colorCorrection(solid(10, [250, 250, 100]), 10, () => true);
		const exposure = 215 / 200;
		expect(gains[2]).toBeCloseTo(1.15 * exposure, 5);
		expect(gains[0]).toBeCloseTo(0.85 * exposure, 5);
	});

	it('never darkens, and brightens at most 1.45 times', () => {
		expect(colorCorrection(solid(10, [250, 250, 250]), 10, () => true).gains).toEqual([1, 1, 1]);
		const dim = colorCorrection(solid(10, [50, 50, 50]), 10, () => true);
		expect(dim.gains[0]).toBeCloseTo(1.45, 5);
	});

	it('does nothing with fewer than 5% reference pixels', () => {
		const result = colorCorrection(solid(100, [220, 200, 170]), 100, (i) => i < 4);
		expect(result).toEqual({ gains: [1, 1, 1], applied: false });
	});
});

describe('keepMainParts', () => {
	it('keeps the largest part and a part of 5%, and drops a part of 1%', () => {
		const width = 100;
		const height = 100;
		const mask = new Uint8Array(width * height);
		const fill = (x0: number, y0: number, w: number, h: number) => {
			for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) mask[y * width + x] = 1;
		};
		fill(10, 10, 40, 50); // 2000 px
		fill(70, 10, 10, 10); // 100 px: 5%
		fill(70, 80, 4, 5); // 20 px: 1%
		const kept = keepMainParts(mask, width, height);
		expect(kept[20 * width + 20]).toBe(1);
		expect(kept[15 * width + 75]).toBe(1);
		expect(kept[82 * width + 71]).toBe(0);
	});

	it('joins pixels that touch at a corner', () => {
		const mask = new Uint8Array([1, 0, 0, 1]);
		expect([...keepMainParts(mask, 2, 2)]).toEqual([1, 0, 0, 1]);
	});
});

describe('placement', () => {
	it('fills STUDIO_FILL of the limiting side and centres the item', () => {
		const tall = placement(100, 1000);
		expect(tall.height).toBe(Math.round(STUDIO_HEIGHT * STUDIO_FILL));
		expect(tall.left).toBe(Math.round((STUDIO_WIDTH - tall.width) / 2));
		const wide = placement(1000, 100);
		expect(wide.width).toBe(Math.round(STUDIO_WIDTH * STUDIO_FILL));
		expect(wide.top).toBe(Math.round((STUDIO_HEIGHT - wide.height) / 2));
	});

	it('enlarges a small item', () => {
		expect(placement(30, 40).height).toBe(Math.round(STUDIO_HEIGHT * STUDIO_FILL));
	});
});

describe('makeStudio', () => {
	it('with a cutout: a transparent 3:4 canvas with the item centred and its color corrected', async () => {
		const { original, cutout } = await photoWithCutout(600, 800, {
			left: 50,
			top: 100,
			width: 200,
			height: 300
		});
		const out = await sharp(await makeStudio(original, cutout))
			.raw()
			.toBuffer({ resolveWithObject: true });
		expect([out.info.width, out.info.height]).toEqual([STUDIO_WIDTH, STUDIO_HEIGHT]);
		expect(out.info.channels).toBe(4);
		const at = (x: number, y: number) => {
			const i = (y * out.info.width + x) * 4;
			return [...out.data.subarray(i, i + 4)];
		};
		// The corner is transparent.
		expect(at(0, 0)[3]).toBe(0);
		// The item is in the middle and opaque. The warm background gave it more blue.
		const middle = at(STUDIO_WIDTH / 2, Math.round(STUDIO_HEIGHT / 2));
		expect(middle[3]).toBe(255);
		expect(middle[2]).toBeGreaterThan(200);
		// The item fills STUDIO_FILL of the height (300 / 200 is taller than 3:4).
		let top = 0;
		while (at(STUDIO_WIDTH / 2, top)[3] < 128) top++;
		expect(Math.abs(top - (STUDIO_HEIGHT * (1 - STUDIO_FILL)) / 2)).toBeLessThan(4);
		// The shadow is below the item: half transparent ink under its bottom edge.
		const below = at(STUDIO_WIDTH / 2, STUDIO_HEIGHT - top + 10);
		expect(below[3]).toBeGreaterThan(0);
		expect(below[3]).toBeLessThan(128);
	});

	it('drops a stray bit of the cutout', async () => {
		const { original, cutout } = await photoWithCutout(
			600,
			800,
			{ left: 200, top: 200, width: 200, height: 300 },
			undefined,
			undefined,
			{ left: 0, top: 780, width: 20, height: 20 }
		);
		const out = await sharp(await makeStudio(original, cutout))
			.raw()
			.toBuffer({ resolveWithObject: true });
		// Without the bit, the item alone sets the box, so it fills the height and is centred.
		const alphaAt = (x: number, y: number) => out.data[(y * out.info.width + x) * 4 + 3];
		let top = 0;
		while (alphaAt(STUDIO_WIDTH / 2, top) < 128) top++;
		expect(Math.abs(top - (STUDIO_HEIGHT * (1 - STUDIO_FILL)) / 2)).toBeLessThan(4);
	});

	it('without a cutout: an opaque 3:4 crop from the centre, never larger than the photo', async () => {
		const original = await sharp({
			create: { width: 900, height: 600, channels: 3, background: '#8899aa' }
		})
			.jpeg()
			.toBuffer();
		const meta = await sharp(await makeStudio(original, null)).metadata();
		expect([meta.width, meta.height]).toEqual([450, 600]);
		expect(meta.hasAlpha).toBe(false);
	});

	it('handles an empty cutout as no cutout', async () => {
		const original = await sharp({
			create: { width: 300, height: 400, channels: 3, background: '#808080' }
		})
			.jpeg()
			.toBuffer();
		const empty = await sharp({
			create: { width: 300, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
		})
			.png()
			.toBuffer();
		const meta = await sharp(await makeStudio(original, empty)).metadata();
		expect([meta.width, meta.height]).toEqual([300, 400]);
		expect(meta.hasAlpha).toBe(false);
	});
});

describe('itemMask', () => {
	const W = 100;
	const H = 100;
	const blank = () => new Uint8Array(W * H);
	const rect = (a: Uint8Array, x0: number, y0: number, w: number, h: number, value: number) => {
		for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) a[y * W + x] = value;
	};

	it('drops a thin solid line that runs to the edge, with what hangs from it', () => {
		const alpha = blank();
		rect(alpha, 30, 30, 40, 50, 255); // the item
		rect(alpha, 0, 10, 100, 3, 255); // a door frame bar across the photo
		rect(alpha, 48, 13, 3, 17, 255); // joined to the item through a hook
		const mask = itemMask(alpha, W, H);
		expect(mask[11 * W + 5]).toBe(0);
		expect(mask[11 * W + 95]).toBe(0);
		expect(mask[20 * W + 49]).toBe(0);
		expect(mask[50 * W + 50]).toBe(1);
	});

	it('keeps a thin hanger and hook that stay inside the photo', () => {
		const alpha = blank();
		rect(alpha, 30, 30, 40, 50, 255); // the item
		rect(alpha, 40, 26, 20, 3, 255); // the hanger bar
		rect(alpha, 48, 15, 3, 11, 255); // the hook
		const mask = itemMask(alpha, W, H);
		expect(mask[27 * W + 42]).toBe(1);
		expect(mask[18 * W + 49]).toBe(1);
	});

	it('drops a large soft haze next to the item, and keeps a small soft part', () => {
		const alpha = blank();
		rect(alpha, 40, 30, 40, 50, 255); // the item, 2000 px
		rect(alpha, 5, 30, 35, 50, 180); // haze, 1750 px
		rect(alpha, 55, 25, 8, 5, 200); // a small soft part on top, 40 px
		const mask = itemMask(alpha, W, H);
		expect(mask[50 * W + 10]).toBe(0);
		expect(mask[27 * W + 58]).toBe(1);
		expect(mask[50 * W + 60]).toBe(1);
	});

	it('fills a see-through patch inside the item', () => {
		const alpha = blank();
		rect(alpha, 20, 20, 60, 60, 255);
		rect(alpha, 40, 40, 20, 20, 200);
		expect(itemMask(alpha, W, H)[50 * W + 50]).toBe(1);
	});
});
