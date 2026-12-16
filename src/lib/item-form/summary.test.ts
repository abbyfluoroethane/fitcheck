import { describe, expect, it } from 'vitest';
import { emptyStyle } from './style-picker';
import { pickerSpecs } from './style-picker';
import {
	PHOTO_UNREADABLE,
	checkPhotoFile,
	colorSummary,
	filledCount,
	fitSummary,
	moreSummary,
	photoIssue
} from './summary';

const noSize = { sizeSystem: '', size: '', sizeWidth: '' };

describe('section summaries', () => {
	it('names the colors', () => {
		expect(colorSummary('', '')).toBeNull();
		expect(colorSummary('denim_medium', '')).toBe('Medium wash');
		expect(colorSummary('black', 'white')).toBe('Black / White');
	});

	it('joins the size and the set style values in form order', () => {
		const specs = pickerSpecs('bottoms', 'Jeans');
		const style = { ...emptyStyle(), rise: 'high', cut: 'straight', length: 'full' };
		expect(fitSummary({ sizeSystem: 'waist', size: '32x30', sizeWidth: '' }, style, specs)).toBe(
			'32×30 · Straight · High · Full'
		);
		expect(fitSummary(noSize, emptyStyle(), specs)).toBeNull();
		expect(fitSummary(noSize, emptyStyle(), specs, 'Runs small')).toBe('Fit notes');
	});

	it('says inseam after a number', () => {
		const specs = pickerSpecs('bottoms', 'Shorts');
		expect(fitSummary(noSize, { ...emptyStyle(), inseam: '5' }, specs)).toMatch(/inseam$/);
	});

	it('sums up the rest', () => {
		const base = {
			brand: '',
			model: '',
			quantity: 1,
			unitLabel: 'Pairs',
			tags: '',
			notes: '',
			acquiredOn: ''
		};
		expect(moreSummary(base)).toBeNull();
		expect(moreSummary({ ...base, brand: "Levi's", model: '724', quantity: 2, tags: 'a, b' })).toBe(
			"Levi's 724 · 2 pairs · 2 tags"
		);
	});

	it('counts filled values', () => {
		expect(filledCount(['', ' ', 'x', null, true, false])).toBe(2);
	});
});

describe('photo check', () => {
	it('knows the photo types that the server reads', () => {
		expect(photoIssue(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
		expect(photoIssue(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
		const heic = new TextEncoder().encode('\0\0\0\x18ftypheic');
		expect(photoIssue(heic)).toBeNull();
		expect(photoIssue(new TextEncoder().encode('hello world'))).toBe(PHOTO_UNREADABLE);
	});

	it('refuses an empty or a text file', async () => {
		expect(await checkPhotoFile(new Blob([]))).toBe(PHOTO_UNREADABLE);
		expect(await checkPhotoFile(new Blob(['not a photo']))).toBe(PHOTO_UNREADABLE);
		expect(await checkPhotoFile(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xdb])]))).toBeNull();
	});
});
