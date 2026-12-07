// The services of this process. Routes and the MCP endpoint get the services here.
// Tests do not use this file: they make services on a test database, or use the fakes in
// src/lib/server/testing/fakes.ts.

import { getDb } from './db';
import { getBaseEnv } from './env';
import { createItemService, type ItemService } from './items';
import { createPhotoService, type PhotoService } from './photos';

export interface Services {
	items: ItemService;
	photos: PhotoService;
}

let shared: Services | null = null;

/** The first call opens the database and applies the migrations. */
export function getServices(): Services {
	if (!shared) {
		const db = getDb();
		shared = {
			items: createItemService(db),
			photos: createPhotoService(db, getBaseEnv().photosDir)
		};
	}
	return shared;
}
