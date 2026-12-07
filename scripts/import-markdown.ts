// One-time import of items from markdown that Outline exports. Work package F owns this file.
//
//   npm run import:markdown -- <file> --category tops [--dry-run]
//
// The import writes through the item service (getServices().items), not the database.

import { runCli } from '../src/lib/server/import/cli';
import { getServices } from '../src/lib/server/services';

process.exitCode = await runCli(
	process.argv.slice(2),
	{ out: (line) => console.log(line), err: (line) => console.error(line) },
	() => getServices().items
);
