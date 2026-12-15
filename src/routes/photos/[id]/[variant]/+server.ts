// Serves a photo file to the web UI: /photos/<photoId>/<original|thumb|mcp>.
// Needs a session (hooks.server.ts). Work package B owns this file.

import fs from 'node:fs';
import { Readable } from 'node:stream';
import { error } from '@sveltejs/kit';
import { servicesOf } from '#lib/server/services.ts';
import { PHOTO_VARIANTS, type PhotoVariant } from '#lib/shared/types.ts';
import type { RequestHandler } from './$types';

function isVariant(value: string): value is PhotoVariant {
	return (PHOTO_VARIANTS as readonly string[]).includes(value);
}

export const GET: RequestHandler = async ({ params, locals, request }) => {
	if (!isVariant(params.variant)) error(404, 'No such photo size');
	const file = await servicesOf(locals.user).photos.getFile(params.id, params.variant);
	if (!file) error(404, 'No such photo');

	// The thumb and mcp files change when the background is removed or restored. The ETag lets
	// the browser keep its copy until then.
	const stat = fs.statSync(file.path);
	const etag = `"${stat.size.toString(36)}-${Math.floor(stat.mtimeMs).toString(36)}"`;
	const cache = 'private, no-cache';
	if (request.headers.get('if-none-match') === etag) {
		return new Response(null, { status: 304, headers: { etag, 'cache-control': cache } });
	}

	const body = Readable.toWeb(fs.createReadStream(file.path)) as ReadableStream<Uint8Array>;
	return new Response(body, {
		headers: {
			'content-type': file.contentType,
			'content-length': String(file.size),
			etag,
			'cache-control': cache,
			'x-content-type-options': 'nosniff'
		}
	});
};
