# fitcheck architecture

fitcheck is a wardrobe catalog. Each user has their own closet. It has a web UI to add and edit clothes, and an MCP endpoint that lets Claude search the catalog and see the photos. Claude is the stylist. The app does not suggest outfits.

## Stack

| Part       | Choice                                                                            |
| ---------- | --------------------------------------------------------------------------------- |
| App        | SvelteKit 3, Svelte 5 with runes, TypeScript, `adapter-node`, Node 22             |
| UI         | shadcn-svelte (style vega, base color neutral), Tailwind 4, `mode-watcher`        |
| Database   | SQLite with `better-sqlite3`, `drizzle-orm`, migrations from `drizzle-kit`        |
| Photos     | Files on disk, copies made with `sharp`                                           |
| Web login  | Pocket ID (OIDC) with `openid-client`, session cookie signed with `jose`          |
| MCP        | `@modelcontextprotocol/sdk`, Streamable HTTP, served at `/mcp` by the same server |
| Validation | `zod` 4                                                                           |
| Tests      | `vitest`                                                                          |

## Layout

```text
drizzle/                      migrations (generated, do not edit)
docs/mcp-auth.md              MCP auth design and setup
docs/ui.md                    UI decisions and rules
docs/registry/                scripts that run the shadcn-svelte CLI on a local registry
docs/work-packages/           one file per work package
scripts/import-markdown.ts    one-time import
src/
  app.css                     Tailwind and the shadcn-svelte theme
  app.html                    HTML shell
  hooks.server.ts             migrations and setup at start, setup gate, session gate
  lib/
    shared/types.ts           Item, Photo, filters, zod schemas   (client and server)
    shared/sections.ts        default sections                    (client and server)
    shared/status.ts          how each status looks               (client and server)
    shared/fit-status.ts      fit status values and inference     (client and server)
    shared/profile.ts         measurements, units, profile shapes (client and server)
    shared/locations.ts       Location, name rules, findLocation  (client and server)
    shared/wear.ts            wear states and labels              (client and server)
    shell/nav.ts              PageMeta, addresses, sidebar data   (client and server)
    closet/                   closet URL state and load logic, select mode and its bulk action
    laundry/                  load logic and the "Laundry done" action of the laundry screen
    item-form/                form parsing and form actions of quick add and the item screen
    profile/                  form parsing of the profile screen
    setup/                    wizard steps, origin check, form result (client and server)
    utils.ts, hooks/          shadcn-svelte helpers (CLI output)
    components/ui/            shadcn-svelte components (CLI output, do not edit)
    components/shell/         the app shell: sidebar, header
    components/shared/        fitcheck components that every screen shares
    components/<area>/        components of one work package
    server/
      env.ts                  the one reader of process.env, overlay of stored settings
      settings.ts             SettingsStore on the setting table, getSettings()
      setup.ts                setup token, proof cookie, setup gate, startSetup, finishSetup
      issuer-check.ts         checks the Pocket ID discovery document
      errors.ts               NotFoundError, ValidationError
      validate.ts             parseOrThrow(schema, input)
      db/schema.ts            drizzle schema
      db/index.ts             openDb, getDb
      items.ts                item service
      photos.ts               photo service
      profile.ts              profile service: measurements, unit, current sizes, current location
      locations.ts            location service: list, create, rename, reorder, default, archive
      services.ts             getServices(): { items, locations, photos, profile }
      auth.ts                 web login and session
      mcp-auth.ts             bearer check for /mcp
      oauth.ts                OAuth server for MCP clients (DCR, code + PKCE, refresh)
      csrf.ts                 cross-site form check (SvelteKit's own is off)
      mcp/schemas.ts          MCP tool names and inputs
      mcp/tools.ts            MCP tool handlers
      mcp/server.ts           MCP server and HTTP handler
      testing/                test database, fakes, contract tests
  routes/
    +layout.svelte            styles, color mode, toasts
    +error.svelte             errors outside the app shell
    (app)/+layout.*           the app shell, with the sidebar counts
    (app)/+page.*             overview
    (app)/closet/             closet: grid, filters, search
    (app)/laundry/            laundry: every dirty item, "Laundry done"
    (app)/add/                quick add
    (app)/items/[id]/         item screen
    (app)/profile/            profile: current sizes, measurements and their history
    (app)/settings/           settings
    photos/[id]/[variant]/    photo files
    auth/login|callback|logout
    setup/                    setup wizard, with no sidebar
    mcp/                      MCP endpoint
    .well-known/oauth-protected-resource/   metadata for MCP clients
    healthz/                  liveness check
```

## Data flow

```text
browser ──> hooks.server.ts (session) ──> +page.server.ts (load, actions) ──┐
                                                                            ├──> ItemService ──> SQLite
Claude ───> /mcp (mcp-auth.ts) ──> mcp/server.ts ──> mcp/tools.ts ──────────┤
                                                                            └──> PhotoService ─> SQLite + files
```

Rules:

- The web UI and the MCP tools call only `ItemService`, `LocationService`, `PhotoService` and `ProfileService`. They do not import `db/`.
- Only `items.ts`, `locations.ts`, `photos.ts`, `profile.ts`, `settings.ts`, `users.ts` and `oauth.ts` use the database. `items.ts` writes `item`, `tag` and `item_tag`, and reads `photo` and `current_size`. `profile.ts` writes `profile`, `measurement` and `current_size`. When a current size changes, it calls `reinferFitStatus` from `items.ts` in the same transaction, so `items.ts` stays the one writer of `item`. `locations.ts` writes `location`, and reads and moves items only through `items.ts` (`countItemsByLocation`, `moveAllItems`). When it archives a location, it moves the items with `moveAllItems` and clears the current location with `clearCurrentLocation` from `profile.ts`, in its own transaction. `items.ts` and `profile.ts` read locations through the helpers in `locations.ts` (`activeLocationOrThrow`, `loadLocation`), and `items.ts` gets the default from `ensureDefaultLocation`, which makes `Closet` for a user who has no location. `photos.ts` writes `photo` and the files, and reads `item`. `settings.ts` reads and writes `setting`. `users.ts` reads and writes `user`. `oauth.ts` reads and writes `mcp_grant`.
- A service belongs to one user. Routes get the services of the signed-in user from `servicesOf(locals.user)`, and `/mcp` from `getServices(principal.subject)`. Every query of a service filters on its owner, so another user's id acts as an unknown id. Tests make services on a test database, or use the fakes.
- Only `env.ts` reads `process.env`. `getBaseEnv()` gives the values that the server needs before the database opens. `getEnv()` adds the settings: each one from its env var, else from the `setting` table. An env var always wins. Server code does not use `$env`, because the import script and the tests run outside SvelteKit.

## Data model

Eleven tables: `user`, `item`, `photo`, `tag`, `item_tag`, `setting`, `mcp_grant`, `profile`, `measurement`, `current_size`, `location`. The schema is `src/lib/server/db/schema.ts`. All columns are typed. There are no JSON columns.

- `user` has one row per person who signed in. Its id is the Pocket ID `sub` ("dev" with the dev bypass).
- `item.owner_id` and `tag.owner_id` name the user. They are not foreign keys: the items from before multi-user support can wait for their owner (`adoptUnowned`). Tag names are unique per owner.
- `item.group_id` puts variants of one base item together: the same name, brand, model, category and section (`GROUP_FIELDS`), with their own color, size, photos, status and the rest. An item that is alone has its own id there. The item service keeps the group fields equal in a group.
- `item.fit` is the cut of the garment (fitted, regular, loose, oversized). `item.fit_status` is how the variant fits the user now (too small, snug, fits, loose, too big), with `fit_status_source`: `inferred` or `manual`. An inferred value comes from the size and the user's current size in the same system (`src/lib/shared/fit-status.ts`). The item service sets it on each write, and the profile service sets it again when a current size changes. A manual value always wins. Null clears it, and inference takes over again.
- `profile` has one row per user who changed their profile: the unit to show lengths in. `measurement` holds each body measurement with its date, in cm, so the rows of a user are the history. `current_size` holds the size that fits now, one row per user and size system. The bra size is the current size of the `bra` system. All three are private to their owner, the same as items.
- `location` holds the places where a user keeps clothes: a closet, a dresser, a storage bin, another home. Each user has their own list, with a display order (`sort_order`) and exactly one default (`is_default`), where new items go. A user always has one location that is not archived: the service makes `Closet` when a user has none. Names are unique per user among the locations that are not archived, ignoring case. A location is never deleted. To archive one, its items (archived items too) move to another location first, in the same transaction. The default cannot be archived.
- `item.location_id` is where the variant is, `item.wear` is `clean` or `dirty`, and `item.last_worn_at` is the day it was last marked dirty. Marking it clean keeps the date. An input of "worn" is another word for dirty (`findWear`). The 0013 migration turned each `worn` item into `dirty`. All three are per variant, not group fields. Claude sees clean and dirty items, and each one says its wear: the tool descriptions tell Claude to keep a dirty item out of an outfit. The laundry screen (`/laundry`) lists every dirty variant and marks them clean with `ItemService.markClean`. `location_id` is null only on items with no owner yet: the one-time backfill (`backfillLocations`, while the setting `locations_backfill_pending` exists) put every owned item in a `Closet`, and `adoptUnowned` places adopted items in the default location.
- `profile.current_location_id` is the location where the user is now, or null for everywhere. Claude searches there first. The web closet does not filter by it.
- `photo.cutout_path` is the PNG with the background removed, or null. The thumb and mcp copies come from the cutout when there is one. The original always stays.

- Ids of items, photos and locations are ULIDs.
- Datetimes are ISO 8601 UTC text. Dates are `YYYY-MM-DD` text.
- `item.section` is free text. The default sections are a constant in `src/lib/shared/sections.ts`. There is no section table.
- `item.color` is `''` until the user sets it, so quick add needs only category, section and name.
- An item is never deleted. `archived_at` hides it.
- A partial unique index permits at most one primary photo per item. The photo service keeps it at exactly one when the item has photos.
- Photo paths in the database are relative to `PHOTOS_DIR`.
- `setting` holds key and value text. The keys are the env var names that the setup wizard stores (`SETTING_KEYS` in `env.ts`), `setup_completed_at` and `setup_token_hash`.

To change the schema: edit `schema.ts`, run `npm run db:generate`, commit the new file in `drizzle/`. The server applies new migrations when it starts.

## Contracts

These files are the contracts between the work packages. Read them before you write code.

| File                                                  | Contract                                                                                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `src/lib/shared/types.ts`                             | `Item`, `ItemDetail`, `Photo`, `ItemFilters`, `itemCreateSchema`, `itemUpdateSchema`, `itemFiltersSchema`, `photoUrl()` |
| `src/lib/server/items.ts`                             | `ItemService`                                                                                                           |
| `src/lib/server/photos.ts`                            | `PhotoService`, size constants, file layout                                                                             |
| `src/lib/server/profile.ts`                           | `ProfileService`                                                                                                        |
| `src/lib/server/locations.ts`                         | `LocationService`                                                                                                       |
| `src/lib/shared/locations.ts`                         | `Location`, `locationNameSchema`, `findLocation`                                                                        |
| `src/lib/shared/wear.ts`                              | Wear states (clean, dirty), labels, `setsLastWorn`, `findWear`                                                          |
| `src/lib/shared/fit-status.ts`                        | Fit status values, `inferFitStatus`, `resolveFitStatus`, the filter shortcuts                                           |
| `src/lib/shared/profile.ts`                           | `Profile`, `Measurement`, `profileUpdateSchema`, units                                                                  |
| `src/lib/server/auth.ts`                              | `getSessionUser`, `beginLogin`, `completeLogin`, `logout`, `isPublicPath`, `decideLoginAccess`                          |
| `src/lib/server/env.ts`                               | `getBaseEnv`, `getEnv`, `readBaseEnv`, `readEnv`, `SETTING_KEYS`, `Env.sources`                                         |
| `src/lib/server/settings.ts`                          | `SettingsStore`, `getSettings`                                                                                          |
| `src/lib/server/mcp-auth.ts`                          | `authenticateMcpRequest`, `mcpAuthErrorResponse`, `protectedResourceMetadata`                                           |
| `src/lib/server/oauth.ts`                             | `registerClient`, `issueCode`, `exchangeCode`, `refresh`, `findGrant`, `listConnections`, `revokeConnection`            |
| `src/lib/server/mcp/schemas.ts`                       | MCP tool names and input shapes                                                                                         |
| `src/lib/server/testing/item-service.contract.ts`     | Behavior of `ItemService`, as tests                                                                                     |
| `src/lib/server/testing/profile-service.contract.ts`  | Behavior of `ProfileService` and of fit status, as tests                                                                |
| `src/lib/server/testing/location-service.contract.ts` | Behavior of `LocationService`, and of location and wear in the other services, as tests                                 |
| `src/lib/shell/nav.ts`                                | `PageMeta`, `Crumb`, `itemUrl`, `addUrl`, the path constants                                                            |
| `src/lib/closet/filters.ts`                           | `ClosetState`, `parseClosetState`, `closetUrl`                                                                          |
| `src/lib/shared/status.ts`                            | Badge variant and short label of each status                                                                            |
| `src/lib/components/shared/`                          | The shared components. `docs/ui.md` lists their props                                                                   |
| `src/lib/components/shell/`                           | The app shell                                                                                                           |

A builder does not change a contract in silence. If a change is necessary, make it and describe it first in the report.

## Conventions

### Imports

- From `src/routes`, import with the `#lib` alias and the real file extension: `import { getServices } from '#lib/server/services.ts'`.
- For a UI component, import its index file: `import { Button } from '#lib/components/ui/button/index.ts'`. For a component with parts, import the namespace: `import * as Card from '#lib/components/ui/card/index.ts'`.
- Inside `src/lib`, use relative imports with no extension: `import { getEnv } from './env'`.
- SvelteKit 3 has no `$lib` alias. `#lib` comes from `imports` in `package.json`. The shadcn-svelte CLI writes `#lib` imports too (see `components.json`), with the `.js` extension of its sources.
- Hook types come from `@sveltejs/kit/hooks`.

### Svelte

- Svelte 5 runes only: `$props`, `$state`, `$derived`, `$effect`. No `export let`, no stores, no `$:`.
- Use `onclick`, not `on:click`. Use snippets, not slots.
- One component per file, with a kebab-case name. Put the components of a work package in its own directory under `src/lib/components/`.
- Do not edit `src/lib/components/ui/` or `src/lib/hooks/`. Do not run the shadcn-svelte CLI. `docs/ui.md` lists the installed components. If you need one more, say so in your report.
- Icons come from `@lucide/svelte`, one import per icon: `import PlusIcon from '@lucide/svelte/icons/plus'`.

### Look

`docs/ui.md` has the full rules. In short:

- The look is shadcn-svelte with its defaults: style vega, base color neutral, font Inter. Build a screen from the components in `src/lib/components/ui/` and the shared components in `src/lib/components/shared/`.
- Use the theme colors through Tailwind (`bg-background`, `text-muted-foreground`, `bg-primary`). Do not write a color value in a component.
- `mode-watcher` sets light, dark or system. Check every screen in light and in dark.
- Navigation is the shadcn sidebar on every screen size. On a phone it is a sheet.
- Every screen in the app shell returns a `PageMeta` (title and breadcrumb) from its `load`.
- Design for a phone first. The width of a phone is the base layout.

### Reads and writes in the web UI

- Reads: `load` in `+page.server.ts`. Filters are URL query parameters.
- Writes: form actions in `+page.server.ts`, with `use:enhance`. The app needs JavaScript, because the sidebar and many controls do.
- `+server.ts` routes are only for things that are not pages: photo files, auth redirects, `/mcp`, metadata, `/healthz`.
- The closet URL is `/closet?category=<category>&section=<text>&color=<text>&tag=<name>&status=<status>&fitStatus=<value>&outgrown=1&location=<id>&wear=dirty&q=<text>&archived=1`. Each parameter is optional. `location` can repeat. `wear=dirty` shows only the dirty items. An old address with `wear=worn` reads as dirty, and `wear=clean` is no filter. With no category, the closet shows all categories. With no `location`, it shows every location. It does not start on the current location. With exactly one `location`, for a user who has more than one, the title of the screen is the name of that location (`closetTitle`, `closetCrumbs`). With no `fitStatus`, the closet hides the outgrown items (too small, too big). `outgrown=1` shows them. Items with no fit status always show.
- Links are plain `href` values from the URL helpers (`closetUrl`, `itemUrl`, `addUrl`). The app has no base path.
- The photo URL is `photoUrl(photoId, variant)`: `/photos/<photoId>/<original|thumb|mcp>`.

### Errors

- A service throws `NotFoundError` or `ValidationError` (`src/lib/server/errors.ts`). It throws nothing else on purpose.
- In a `load`: `NotFoundError` becomes `error(404, ...)`.
- In an action: `ValidationError` becomes `fail(400, { issues, values })`. Show each issue next to its field.
- In an MCP tool: both become a result with `isError: true` and the message as text. The HTTP status stays 200.
- Write error text in plain words. Say what is wrong and what to do.

### Auth

- Before setup is complete, `hooks.server.ts` sends every path to `/setup`, except the open paths in `setupGate` (`setup.ts`). The wizard needs the setup token from the server log, its proof cookie, or an admin session.
- After setup, `hooks.server.ts` requires a session for every path, except the paths in `isPublicPath`.
- The admins are the users in `OIDC_ALLOWED_SUBS` (`isAdmin` in `auth.ts`). With `OIDC_ALLOW_ANY_USER=1` other Pocket ID users can sign in too. Only admins change settings.
- `/mcp` does its own auth (`mcp-auth.ts`): an access token from fitcheck's own OAuth server (`oauth.ts`), or the static token. `/oauth/register` and `/oauth/token` are public. `/oauth/authorize` needs a session. A connection sees the closet of the user who approved it. See `docs/mcp-auth.md`.
- SvelteKit's cross-site form check is off (`vite.config.ts`). `hooks.server.ts` runs the same check (`csrf.ts`), except on `/oauth/token`, which takes form posts from Claude's servers.
- `DEV_AUTH_BYPASS=1` skips both. The server refuses it when `NODE_ENV=production`.

### Tests

- Test files are `*.test.ts` next to the code. They run in Node. There are no browser tests in v1.
- Service tests use `createTestDb()` (`src/lib/server/testing/db.ts`): a new SQLite database in memory with all migrations.
- Photo tests write to a temp directory (`fs.mkdtemp`) and delete it after.
- Tests of MCP tools and of route code use `createFakeServices()` (`src/lib/server/testing/fakes.ts`). Do not wait for another work package.
- Keep logic out of `.svelte` files where you can. Put it in a `.ts` file and test that file.
- Tests do not use the network.
- Every test needs at least one `expect` (`requireAssertions` is on in `vite.config.ts`).

### Dependencies

All dependencies that the plan needs are installed. Do not add one. If you must add one, name it first in your report, because `package.json` and `package-lock.json` then need a manual merge.

### Prose

Docs, comments and commit messages use plain, short, common words and the active voice. No semicolons. One name for one thing.

## Environment variables

`.env.example` has the full list. Only `ORIGIN` is needed in production. The setup wizard stores the OIDC, session and MCP token settings in the database. Each env var in the table is an optional override of the stored value. `npm run dev`, `npm run build`, `npm start` and the import script load `.env`.

| Name                                                  | Default                 | Use                                                             |
| ----------------------------------------------------- | ----------------------- | --------------------------------------------------------------- |
| `DATABASE_PATH`                                       | `data/fitcheck.db`      | SQLite file                                                     |
| `PHOTOS_DIR`                                          | `data/photos`           | Photo files                                                     |
| `MIGRATIONS_DIR`                                      | `drizzle`               | Migration files                                                 |
| `ORIGIN`                                              | `http://localhost:5173` | Public URL. `adapter-node` also reads it                        |
| `DEV_AUTH_BYPASS`                                     | off                     | `1` skips the login. Dev and tests only                         |
| `SETUP_TOKEN`                                         | random at each start    | Token of the setup link                                         |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | none                    | Pocket ID client for the web login                              |
| `OIDC_ALLOWED_SUBS`                                   | empty                   | Pocket ID user ids that can use the app                         |
| `SESSION_SECRET`                                      | made at first start     | Signs the session cookie                                        |
| `MCP_API_TOKEN`                                       | none                    | Static bearer token for `/mcp`                                  |
| `MCP_RESOURCE`                                        | `${ORIGIN}/mcp`         | Resource URL of `/mcp`                                          |
| `BODY_SIZE_LIMIT`                                     | 512 KB                  | `adapter-node` limit. Set `30M` in production for photo uploads |

## Commands

```sh
npm install
cp .env.example .env        # DEV_AUTH_BYPASS=1 is set
npm run dev                 # http://localhost:5173
npm run check               # types
npm run lint                # prettier and eslint
npm run test                # vitest, one run
npm run build               # output in build/
npm start                   # runs build/ with .env
npm run db:generate         # new migration after a schema change
npm run import:markdown -- <file> --category tops
```

Try the MCP endpoint in dev:

```sh
curl -s localhost:5173/mcp \
  -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Backup

The database runs in WAL mode. A file copy can miss recent writes. Use `sqlite3 data/fitcheck.db ".backup 'backup.db'"`, then copy `backup.db` and `data/photos/`.
