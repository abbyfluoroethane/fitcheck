import { describe, expect, it } from 'vitest';
import { SelectMode } from './select-mode.svelte';

describe('SelectMode', () => {
	it('starts off and empty, and a stop clears the selection', () => {
		const mode = new SelectMode(() => ['a', 'b', 'c']);
		expect(mode.active).toBe(false);
		mode.start();
		mode.toggle(['a']);
		expect(mode.ids).toEqual(['a']);
		expect(mode.has(['a'])).toBe(true);
		mode.stop();
		expect(mode.active).toBe(false);
		expect(mode.ids).toEqual([]);
		expect(mode.has(['a'])).toBe(false);
	});

	it('selects all, then none', () => {
		const mode = new SelectMode(() => ['a', 'b']);
		mode.start();
		expect(mode.all).toBe(false);
		mode.toggleAll();
		expect(mode.ids).toEqual(['a', 'b']);
		expect(mode.all).toBe(true);
		mode.toggleAll();
		expect(mode.ids).toEqual([]);
	});

	it('drops the ids that the screen no longer shows', () => {
		let shown = ['a', 'b', 'c'];
		const mode = new SelectMode(() => shown);
		mode.start();
		mode.toggle(['a', 'b']);
		shown = ['b', 'c'];
		expect(mode.ids).toEqual(['b']);
		expect(mode.all).toBe(false);
		shown = [];
		expect(mode.all).toBe(false);
	});

	it('a new start has no selection', () => {
		const mode = new SelectMode(() => ['a']);
		mode.start();
		mode.toggle(['a']);
		mode.start();
		expect(mode.ids).toEqual([]);
	});
});
