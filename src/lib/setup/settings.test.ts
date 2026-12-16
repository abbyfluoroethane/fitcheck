import { describe, expect, it } from 'vitest';
import { loginRows, sourceBadge, sourceLabel, tokenState, type SettingInfo } from './settings';

const unset: SettingInfo = { source: 'default', value: null, saved: false };

describe('loginRows', () => {
	it('shows each value, its source and its step', () => {
		const rows = loginRows({
			origin: 'https://fit.example.com',
			issuer: { source: 'env', value: 'https://id.example.com', saved: true },
			clientId: { source: 'stored', value: 'cid', saved: true },
			allowedSubs: { source: 'stored', value: 'sub-1', saved: true },
			ownerName: 'Abby'
		});
		expect(rows.map((row) => [row.label, row.value, row.source, row.step])).toEqual([
			['Public URL', 'https://fit.example.com', 'env', 'origin'],
			['Pocket ID server', 'https://id.example.com', 'env', 'issuer'],
			['Client ID', 'cid', 'stored', 'client'],
			['Admins', 'Abby', 'stored', 'owner']
		]);
	});

	it('says "Not set" and "No admin" for empty settings', () => {
		const rows = loginRows({
			origin: 'http://localhost:5173',
			issuer: unset,
			clientId: unset,
			allowedSubs: unset,
			ownerName: null
		});
		expect(rows.map((row) => row.value).slice(1)).toEqual(['Not set', 'Not set', 'No admin']);
	});
});

describe('labels', () => {
	it('name each source', () => {
		expect(['env', 'stored', 'default'].map((s) => sourceLabel(s as never))).toEqual([
			'From env var',
			'Saved',
			'Not set'
		]);
	});

	it('show a badge only for a setting that is set', () => {
		expect(sourceBadge('env')).toBe('From env var');
		expect(sourceBadge('stored')).toBe('Saved');
		expect(sourceBadge('default')).toBeNull();
	});

	it('describe the static token without its value', () => {
		expect(tokenState({ source: 'stored', value: null, saved: true })).toBe(
			'A static token is saved.'
		);
		expect(tokenState(unset)).toContain('No static token');
		expect(tokenState({ source: 'env', value: null, saved: true })).toContain('env var');
	});
});
