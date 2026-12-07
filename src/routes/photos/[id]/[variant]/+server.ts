// Serves a photo file to the web UI: /photos/<photoId>/<original|thumb|mcp>.
// Needs a session (hooks.server.ts). Work package B owns this file.

import fs from 'node:fs';
import { Readable } from 'node:stream';
import { error } from '@sveltejs/kit';
import { getServices } from '#lib/server/services.ts';
import { PHOTO_VARIANTS, type PhotoVariant } from '#lib/shared/types.ts';
import type { RequestHandler } from './$types';

function isVariant(value: string): value is PhotoVariant {
	return (PHOTO_VARIANTS as readonly string[]).includes(value);
}

export const GET: RequestHandler = async ({ params }) => {
	if (!isVariant(params.variant)) error(404, 'No such photo size');
	const file = await getServices().photos.getFile(params.id, params.variant);
	if (!file) error(404, 'No such photo');

	const body = Readable.toWeb(fs.createReadStream(file.path)) as ReadableStream<Uint8Array>;
	return new Response(body, {
		headers: {
			'content-type': file.contentType,
			'content-length': String(file.size),
			// A photo file never changes after the service writes it.
			'cache-control': 'private, max-age=31536000, immutable',
			'x-content-type-options': 'nosniff'
		}
	});
};
