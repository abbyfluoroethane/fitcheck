import { describe, expect, it } from 'vitest';
import { isCrossSiteForm } from './csrf';

const ORIGIN = 'https://fitcheck.example.com';

const post = (headers: Record<string, string>, method = 'POST') =>
	new Request(`${ORIGIN}/x`, { method, headers });

const form = { 'content-type': 'application/x-www-form-urlencoded' };

describe('cross-site form check', () => {
	it('refuses a form post from another site', () => {
		expect(
			isCrossSiteForm(post({ ...form, origin: 'https://evil.example.com' }), '/settings', ORIGIN)
		).toBe(true);
	});

	it('refuses a form post with no Origin header', () => {
		expect(isCrossSiteForm(post(form), '/settings', ORIGIN)).toBe(true);
	});

	it('accepts a form post from this site', () => {
		expect(isCrossSiteForm(post({ ...form, origin: ORIGIN }), '/settings', ORIGIN)).toBe(false);
	});

	it('accepts a JSON post, which needs a CORS preflight', () => {
		expect(
			isCrossSiteForm(post({ 'content-type': 'application/json' }), '/oauth/register', ORIGIN)
		).toBe(false);
	});

	it('lets the OAuth token endpoint take form posts from Claude servers', () => {
		expect(isCrossSiteForm(post(form), '/oauth/token', ORIGIN)).toBe(false);
	});

	it('accepts a GET', () => {
		expect(isCrossSiteForm(new Request(`${ORIGIN}/x`), '/settings', ORIGIN)).toBe(false);
	});
});
