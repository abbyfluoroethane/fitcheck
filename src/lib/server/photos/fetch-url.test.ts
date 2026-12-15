import { describe, expect, it } from 'vitest';
import { ValidationError } from '../errors';
import { fetchPublicImage, isPublicAddress } from './fetch-url';

describe('isPublicAddress', () => {
	it('refuses private, loopback, link-local and other inside addresses', () => {
		for (const address of [
			'127.0.0.1',
			'10.1.2.3',
			'172.16.0.1',
			'172.31.255.255',
			'192.168.1.10',
			'169.254.169.254',
			'100.64.0.1',
			'0.0.0.0',
			'224.0.0.1',
			'::1',
			'::',
			'fd00::1',
			'fe80::1',
			'::ffff:127.0.0.1',
			'::ffff:10.0.0.1',
			'64:ff9b::a00:1',
			'not an ip'
		]) {
			expect(isPublicAddress(address), address).toBe(false);
		}
	});

	it('accepts public addresses', () => {
		for (const address of ['93.184.216.34', '172.32.0.1', '8.8.8.8', '2606:4700::1111']) {
			expect(isPublicAddress(address), address).toBe(true);
		}
	});
});

describe('fetchPublicImage', () => {
	it('refuses addresses before it connects', async () => {
		for (const url of [
			'ftp://example.com/a.jpg',
			'file:///etc/passwd',
			'http://127.0.0.1/a.jpg',
			'http://[::1]/a.jpg',
			'http://169.254.169.254/latest/meta-data',
			'https://user:pass@example.com/a.jpg',
			'not a url'
		]) {
			await expect(fetchPublicImage(url, 1000), url).rejects.toBeInstanceOf(ValidationError);
		}
	});

	it('refuses a host name that resolves to a private address', async () => {
		await expect(fetchPublicImage('http://localhost:1/a.jpg', 1000)).rejects.toThrow(
			/public internet/
		);
	});
});
