/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

// Minimal service worker. It makes the app installable. It caches the build files and the static
// files, and serves them cache-first. Every other request goes to the network with no cache.
// It never caches pages, /mcp, /auth/ or /photos/. There is no offline mode.

import { version } from '$app/env';
import { assets, immutable } from '$app/manifest';
import { self as sw } from '$app/service-worker';

const CACHE = `fitcheck-${version}`;
const ASSETS = new Set<string>(
	[...immutable, ...assets].map(({ path }) => (path.startsWith('/') ? path : `/${path}`))
);

sw.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll([...ASSETS]))
			.then(() => sw.skipWaiting())
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
			)
			.then(() => sw.clients.claim())
	);
});

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	// Only the build files and the static files come from the cache. The browser handles the rest.
	if (url.origin !== sw.location.origin || !ASSETS.has(url.pathname)) return;
	event.respondWith(
		caches.open(CACHE).then(async (cache) => (await cache.match(request)) ?? fetch(request))
	);
});
