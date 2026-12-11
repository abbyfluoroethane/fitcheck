// Downloads an image from a public web address, for the MCP tool add_item_photo_from_url.
//
// The address comes from an MCP client, so the download must not reach the server's own
// network (SSRF). Rules:
// - Only http and https.
// - Every address that the host name resolves to must be public. The check runs inside the DNS
//   lookup of the real connection, so a second lookup cannot give another address (DNS rebinding).
// - At most MAX_REDIRECTS redirects. Each one goes through the same checks.
// - At most `maxBytes` of body, and a time limit for the whole download.

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { ValidationError } from '../errors';

export const MAX_REDIRECTS = 3;
export const FETCH_TIMEOUT_MS = 20_000;

/** Downloads the bytes at a URL. Throws ValidationError when the URL is not allowed or fails. */
export type ImageFetcher = (url: string, maxBytes: number) => Promise<Buffer>;

function problem(message: string): ValidationError {
	return new ValidationError([{ path: 'url', message }]);
}

function ipv4Parts(address: string): number[] {
	return address.split('.').map(Number);
}

/** True when an IP address is on the public internet. */
export function isPublicAddress(address: string): boolean {
	const family = net.isIP(address);
	if (family === 4) {
		const [a, b] = ipv4Parts(address);
		if (a === 0 || a === 10 || a === 127) return false; // this network, private, loopback
		if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
		if (a === 169 && b === 254) return false; // link-local, cloud metadata
		if (a === 172 && b >= 16 && b <= 31) return false; // private
		if (a === 192 && b === 168) return false; // private
		if (a === 192 && b === 0) return false; // IETF protocol assignments
		if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
		if (a >= 224) return false; // multicast and reserved
		return true;
	}
	if (family === 6) {
		const lower = address.toLowerCase();
		const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
		if (mapped) return isPublicAddress(mapped[1]);
		if (lower === '::' || lower === '::1') return false;
		const first = parseInt(lower.split(':')[0] || '0', 16);
		if ((first & 0xfe00) === 0xfc00) return false; // unique local fc00::/7
		if ((first & 0xffc0) === 0xfe80) return false; // link-local fe80::/10
		if ((first & 0xff00) === 0xff00) return false; // multicast
		if (lower.startsWith('64:ff9b:')) return false; // NAT64 can reach IPv4 private ranges
		return true;
	}
	return false;
}

/** A DNS lookup that refuses names with a private address. Used by the real connection. */
const publicLookup: net.LookupFunction = (hostname, options, callback) => {
	dns.lookup(hostname, { ...options, all: true }, (err, addresses) => {
		if (err) return callback(err, '', 0);
		const list = addresses;
		const blocked = list.find((entry) => !isPublicAddress(entry.address));
		if (list.length === 0 || blocked) {
			const error = new Error(`${hostname} is not a public address`) as NodeJS.ErrnoException;
			error.code = 'EPRIVATE';
			return callback(error, '', 0);
		}
		if (options.all) {
			return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
		}
		callback(null, list[0].address, list[0].family);
	});
};

function parseUrl(value: string): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw problem('This is not a valid web address.');
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw problem('Use an http or https address.');
	}
	if (url.username || url.password) throw problem('Use an address without a user name.');
	const host = url.hostname.replace(/^\[|\]$/g, '');
	if (net.isIP(host) && !isPublicAddress(host)) {
		throw problem('The address is not on the public internet.');
	}
	return url;
}

function getOnce(
	url: URL,
	maxBytes: number,
	signal: AbortSignal
): Promise<{ redirect: string } | { body: Buffer }> {
	const transport = url.protocol === 'https:' ? https : http;
	return new Promise((resolve, reject) => {
		const request = transport.get(
			url,
			{
				lookup: publicLookup,
				signal,
				headers: { accept: 'image/*', 'user-agent': 'fitcheck (+photo import)' }
			},
			(response) => {
				const status = response.statusCode ?? 0;
				if (status >= 300 && status < 400 && response.headers.location) {
					response.resume();
					resolve({ redirect: new URL(response.headers.location, url).toString() });
					return;
				}
				if (status !== 200) {
					response.resume();
					reject(problem(`The address answered with status ${status}.`));
					return;
				}
				const declared = Number(response.headers['content-length'] ?? 0);
				if (declared > maxBytes) {
					response.destroy();
					reject(problem('The image is too large.'));
					return;
				}
				const parts: Buffer[] = [];
				let size = 0;
				response.on('data', (chunk: Buffer) => {
					size += chunk.length;
					if (size > maxBytes) {
						response.destroy();
						reject(problem('The image is too large.'));
						return;
					}
					parts.push(chunk);
				});
				response.on('end', () => resolve({ body: Buffer.concat(parts) }));
				response.on('error', reject);
			}
		);
		request.on('error', (err: NodeJS.ErrnoException) => {
			if (err.code === 'EPRIVATE') reject(problem('The address is not on the public internet.'));
			else if (err.name === 'AbortError') reject(problem('The download took too long.'));
			else reject(problem(`The download failed: ${err.message}`));
		});
	});
}

/** The real fetcher. */
export const fetchPublicImage: ImageFetcher = async (value, maxBytes) => {
	const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
	let url = parseUrl(value);
	for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
		const result = await getOnce(url, maxBytes, signal);
		if ('body' in result) return result.body;
		url = parseUrl(result.redirect);
	}
	throw problem('The address redirects too many times.');
};
