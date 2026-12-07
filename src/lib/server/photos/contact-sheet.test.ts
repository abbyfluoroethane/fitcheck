import { describe, expect, it } from 'vitest';
import {
	LABEL_TEXT_WIDTH,
	cleanName,
	columnsFor,
	createPangoMeasure,
	escapeXml,
	fitLabel,
	type MeasureLine
} from './contact-sheet';

/** Every character is 10 px wide. */
const fixedMeasure: MeasureLine = (bold, text) => Promise.resolve((bold.length + text.length) * 10);

describe('columnsFor', () => {
	it('uses one row up to 4, then 4 columns up to 12, then 5', () => {
		expect([1, 2, 4, 5, 12, 13, 20].map(columnsFor)).toEqual([1, 2, 4, 4, 4, 5, 5]);
	});
});

describe('escapeXml and cleanName', () => {
	it('escapes the XML characters and cleans whitespace', () => {
		expect(escapeXml('a <b> & c')).toBe('a &lt;b&gt; &amp; c');
		expect(cleanName('  red\n\tsweater \u0000 big ')).toBe('red sweater big');
	});
});

describe('fitLabel', () => {
	it('keeps a short name on one line', async () => {
		expect(await fitLabel(3, 'Red tee', 200, fixedMeasure)).toEqual({
			number: '3.',
			first: 'Red tee',
			second: ''
		});
	});

	it('wraps at a word and cuts line 2 with an ellipsis', async () => {
		// Line 1 holds "12. " plus 16 characters at 200 px.
		const label = await fitLabel(
			12,
			'Black linen shirt with long sleeves and pockets',
			200,
			fixedMeasure
		);
		expect(label.first).toBe('Black linen');
		expect(label.second.endsWith('…')).toBe(true);
		expect(label.second.length * 10).toBeLessThanOrEqual(200);
		expect(label.second.startsWith('shirt with')).toBe(true);
	});

	it('breaks one long word inside the word', async () => {
		const label = await fitLabel(1, 'x'.repeat(200), 100, fixedMeasure);
		expect(label.first).toBe('x'.repeat(7));
		expect(label.second).toBe('x'.repeat(9) + '…');
	});

	it('measures real text with the server font', async () => {
		const measure = createPangoMeasure();
		const short = await measure('1.', ' ab');
		const long = await measure('1.', ' ab'.repeat(10));
		expect(short).toBeGreaterThan(0);
		expect(long).toBeGreaterThan(short);
		const label = await fitLabel(20, 'W'.repeat(200), LABEL_TEXT_WIDTH, measure);
		expect(await measure('20.', ` ${label.first}`)).toBeLessThanOrEqual(LABEL_TEXT_WIDTH);
		expect(await measure('', label.second)).toBeLessThanOrEqual(LABEL_TEXT_WIDTH);
	});
});
