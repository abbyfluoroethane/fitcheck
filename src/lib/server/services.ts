// The services of this process. Routes and the MCP endpoint get the services of one user here.
// Tests do not use this file: they make services on a test database, or use the fakes in
// src/lib/server/testing/fakes.ts.

import { getDb } from './db';
import { getBaseEnv } from './env';
import { createItemService, type ItemService } from './items';
import { createLocationService, type LocationService } from './locations';
import { createPhotoService, rebuildStalePhotos, type PhotoService } from './photos';
import { createProfileService, type ProfileService } from './profile';
import { createRembgRemover, type BackgroundRemover } from './photos/background';

export interface Services {
	items: ItemService;
	locations: LocationService;
	photos: PhotoService;
	profile: ProfileService;
}

let remover: BackgroundRemover | null | undefined;
let rebuildStarted = false;

/** Photos made again per batch, and the pause between batches. One photo at a time. */
const REBUILD_BATCH = 5;
const REBUILD_PAUSE_MS = 2000;

/**
 * Makes the copies of older photos again with the current studio step, in the background,
 * once per process. Runs in small batches with a pause, so the app stays quick.
 */
function startStudioRebuild(): void {
	if (rebuildStarted) return;
	rebuildStarted = true;
	const db = getDb();
	const { photosDir } = getBaseEnv();
	const run = async () => {
		let total = 0;
		for (;;) {
			const done = await rebuildStalePhotos(db, photosDir, REBUILD_BATCH);
			if (done === 0) break;
			total += done;
			await new Promise((resolve) => setTimeout(resolve, REBUILD_PAUSE_MS));
		}
		if (total > 0) console.log(`Made the studio copies of ${total} photos.`);
	};
	run().catch((err) => console.error('The studio rebuild stopped.', err));
}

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
	startStudioRebuild();
	return {
		items: createItemService(db, ownerId),
		locations: createLocationService(db, ownerId),
		photos: createPhotoService(db, getBaseEnv().photosDir, ownerId, {
			backgroundRemover: backgroundRemover()
		}),
		profile: createProfileService(db, ownerId)
	};
}

/** The services of the signed-in user. The routes under (app) always have one (hooks.server.ts). */
export function servicesOf(user: { sub: string } | null): Services {
	if (!user) throw new Error('No signed-in user. hooks.server.ts should have sent a 401.');
	return getServices(user.sub);
}
