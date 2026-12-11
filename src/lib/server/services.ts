// The services of this process. Routes and the MCP endpoint get the services of one user here.
// Tests do not use this file: they make services on a test database, or use the fakes in
// src/lib/server/testing/fakes.ts.

import { getDb } from './db';
import { getBaseEnv } from './env';
import { createItemService, type ItemService } from './items';
import { createPhotoService, type PhotoService } from './photos';
import { createRembgRemover, type BackgroundRemover } from './photos/background';

export interface Services {
	items: ItemService;
	photos: PhotoService;
}

let remover: BackgroundRemover | null | undefined;

function backgroundRemover(): BackgroundRemover | null {
	if (remover === undefined) {
		const { rembgUrl, rembgModel } = getBaseEnv();
		remover = rembgUrl ? createRembgRemover(rembgUrl, rembgModel ?? undefined) : null;
	}
	return remover;
}

/**
 * The services of one user (a Pocket ID `sub`, or "dev"). They see only that user's items.
 * The first call opens the database and applies the migrations.
 */
export function getServices(ownerId: string): Services {
	const db = getDb();
	return {
		items: createItemService(db, ownerId),
		photos: createPhotoService(db, getBaseEnv().photosDir, ownerId, {
			backgroundRemover: backgroundRemover()
		})
	};
}

/** The services of the signed-in user. The routes under (app) always have one (hooks.server.ts). */
export function servicesOf(user: { sub: string } | null): Services {
	if (!user) throw new Error('No signed-in user. hooks.server.ts should have sent a 401.');
	return getServices(user.sub);
}
