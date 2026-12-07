// Liveness check for Docker. Public. It does not touch the database.

import { text } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => text('ok');
