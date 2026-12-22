// One-time import of items from markdown that Outline exports. Work package F owns this file.
//
//   IMPORT_OWNER=<pocket id sub> npm run import:markdown -- <file> --category tops [--dry-run]
//
// The import writes through the item service (getServices(owner).items), not the database.
// The items go to IMPORT_OWNER, else to the first admin in OIDC_ALLOWED_SUBS.

import { runCli } from '../src/lib/server/import/cli';
import { firstAdmin } from '../src/lib/server/auth';
import { getEnv } from '../src/lib/server/env';
import { getServices } from '../src/lib/server/services';

const owner = process.env.IMPORT_OWNER?.trim() || firstAdmin(getEnv());
if (!owner) {
	console.error('Set IMPORT_OWNER to the Pocket ID user id that gets the items.');
	process.exit(1);
}

process.exitCode = await runCli(
	process.argv.slice(2),
	{ out: (line) => console.log(line), err: (line) => console.error(line) },
	() => getServices(owner).items,
	() => getServices(owner).locations
);
