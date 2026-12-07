import { describe, expect, it } from 'vitest';
import { createSettingsStore } from './settings';
import { createTestDb } from './testing/db';

describe('settings store', () => {
	it('writes, reads, changes and deletes values', () => {
		const store = createSettingsStore(createTestDb());
		expect(store.all()).toEqual({});
		store.set({ OIDC_ISSUER: 'https://id.example.com', OIDC_CLIENT_ID: 'id' });
		expect(store.get('OIDC_ISSUER')).toBe('https://id.example.com');
		store.set({ OIDC_ISSUER: 'https://other.example.com', OIDC_CLIENT_ID: null });
		expect(store.all()).toEqual({ OIDC_ISSUER: 'https://other.example.com' });
		expect(store.get('OIDC_CLIENT_ID')).toBeNull();
	});

	it('keeps the values in the database', () => {
		const db = createTestDb();
		createSettingsStore(db).set({ SESSION_SECRET: 'x'.repeat(40) });
		expect(createSettingsStore(db).get('SESSION_SECRET')).toBe('x'.repeat(40));
	});

	it('gives a copy, so a caller cannot change the cache', () => {
		const store = createSettingsStore(createTestDb());
		store.set({ a: '1' });
		const all = store.all();
		all.a = '2';
		expect(store.get('a')).toBe('1');
	});
});
