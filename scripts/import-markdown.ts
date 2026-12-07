// One-time import of items from a markdown file. Work package F owns this file.
//
//   npm run import:markdown -- <file> --category tops [--dry-run]
//
// The script must write through the item service (getServices().items), not the database.

import { getServices } from '../src/lib/server/services';

// Shows that the script can load the services outside SvelteKit.
void getServices;

console.error('not implemented: import-markdown');
process.exitCode = 1;
