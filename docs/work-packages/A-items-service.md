# A: item service

Suggested model: sonnet.

## Goal

Implement `createItemService(db)` in `src/lib/server/items.ts` on SQLite with drizzle. The web UI and the MCP tools read and write items only through this service.

## Files you own

```text
src/lib/server/items.ts
src/lib/server/items.test.ts
src/lib/server/items/**        (optional helper files)
```

## Files to read

```text
ARCHITECTURE.md
src/lib/shared/types.ts                           types and zod schemas
src/lib/shared/sections.ts                        DEFAULT_SECTIONS, canonicalSection, isDefaultSection
src/lib/server/db/schema.ts, db/index.ts
src/lib/server/errors.ts, validate.ts
src/lib/server/testing/db.ts                      createTestDb()
src/lib/server/testing/fakes.ts                   a reference implementation in memory
src/lib/server/testing/item-service.contract.ts   the behavior you must match
```

## Contract

The `ItemService` interface in `src/lib/server/items.ts`. Keep the interface and its comments. Replace the stub.

Details that the interface comments do not give:

- Parse every input with `parseOrThrow` and the zod schemas. Do not write a second set of rules.
- `create` and `update` store the section with `canonicalSection(category, section)`.
- Tags: find or make the `tag` row by name, then set the `item_tag` rows. Remove `tag` rows that no item uses after an update.
- Run each write in one transaction (`db.transaction`). `better-sqlite3` is synchronous, so the methods can do the work and return a resolved promise.
- `updatedAt` must be later than the old value after each write. If the clock gives the same millisecond, add 1 ms.
- Text matches ignore case. Escape `%`, `_` and `\` in user text before `LIKE`.
- `search` must not run one query per item for tags and the primary photo. Load them for the full result in a fixed number of queries.
- `Item.primaryPhotoId` and `ItemDetail.photos` come from the `photo` table. Read it. Do not write it: the photo service owns it.
- Photo order in `ItemDetail.photos`: the primary photo first, then `created_at` ascending, then id.
- `getMany` with more than 500 ids must still work (SQLite has a limit on variables: split the list).

## Acceptance criteria

1. `src/lib/server/items.test.ts` calls `describeItemServiceContract('sqlite', () => createItemService(createTestDb()))` and every contract test passes.
2. More tests in the same file, at least:
   - A `%` or `_` in `text` matches only that character.
   - `text` finds an item by a tag name, and the item shows one time when two tags match.
   - `update` with a new `category` and no `section` keeps the section text.
   - Tag rows that no item uses are gone after `update(id, { tags: [] })`.
   - `get` gives the photos in the right order. Insert `photo` rows with drizzle in the test.
   - `search` gives the right `primaryPhotoId`.
   - `count` equals the length of `search` with a high limit, for three different filters.
   - Two items made in the same millisecond get different ids.
   - `getMany` with 600 ids.
3. No file outside "Files you own" changes.
4. `npm run check`, `npm run lint`, `npm run test` and `npm run build` pass.
