import { describe, expect, it } from 'vitest';
import { originWarnings } from './origin';

describe('originWarnings', () => {
	it('gives nothing when the browser is on ORIGIN with https', () => {
		expect(originWarnings('https://fit.example.com', 'https://fit.example.com')).toEqual([]);
		expect(originWarnings('http://localhost:5173', 'http://localhost:5173')).toEqual([]);
	});

	it('warns when the browser is on another address', () => {
		const [warning] = originWarnings('https://fit.example.com', 'http://10.0.0.5:3000');
		expect(warning.kind).toBe('mismatch');
	});

	it('warns about http on a host that is not local', () => {
		const kinds = originWarnings('http://fit.lan', 'http://fit.lan').map((w) => w.kind);
		expect(kinds).toEqual(['http']);
	});
});
