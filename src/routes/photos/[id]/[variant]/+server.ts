// Serves a photo file to the web UI: /photos/<photoId>/<original|thumb|mcp>.
// Needs a session (hooks.server.ts). Work package B owns this file.

import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	error(501, 'not implemented');
};
