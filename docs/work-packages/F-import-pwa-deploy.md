# F: import script, PWA, Docker, README

Suggested model: sonnet.

## Goal

1. A one-time import of items from markdown tables.
2. A PWA manifest, icons and a minimal service worker, so the app installs on a phone.
3. A Dockerfile and a compose file.
4. The README for a person who runs the app.

## Files you own

```text
scripts/**
src/lib/server/import/**          (the parser and the import logic, with tests)
src/service-worker.ts
static/**                         (manifest.webmanifest, icons/, robots.txt)
src/lib/assets/favicon.svg
Dockerfile
docker-compose.yml
.dockerignore
README.md
docs/deploy.md
```

## Files to read

```text
ARCHITECTURE.md
docs/mcp-auth.md
.env.example
src/lib/shared/types.ts, sections.ts
src/lib/server/items.ts, services.ts, env.ts, errors.ts
src/lib/server/testing/fakes.ts
src/app.html                      it links /manifest.webmanifest and /icons/icon-192.png already
src/lib/server/auth.ts            isPublicPath: /manifest.webmanifest, /service-worker.js and /icons/ need no session
```

## Contract: import

Command: `npm run import:markdown -- <file> --category <category> [--dry-run]`

The input is one markdown file per category. Example:

```markdown
## Leggings

| Item                  | Color        | Fit               | Status | Notes       |
| --------------------- | ------------ | ----------------- | ------ | ----------- |
| Fleece-lined leggings | Black        | Snug, high waist  | Love   | Winter only |
| Printed leggings      | Blue / white | Loose at the knee | Rarely |             |
```

Rules:

- A `## ` heading starts a section. The heading text is the section. Use `canonicalSection`.
- A table must have the column `Item`. The other columns are optional and can be in any order. Match column names with no regard to case. Skip a column with an unknown name and print a warning one time.
- `Item` gives `name`. `Fit` gives `fit`. `Notes` gives `notes`.
- `Color`: the text before the first `/`, `,` or `and` gives `color`. The rest gives `colorSecondary`.
- `Status`: map by the first word, with no regard to case: love, ok, rarely, donate. Also accept "okay", "rare" and "rarely worn". An empty cell gives `ok`. Another value gives `ok` and a warning with the line number.
- Remove markdown marks from cells: `**bold**`, `_italic_`, `` `code` ``, links `[text](url)` (keep the text), `<br>` (to a space). `\|` is a pipe inside a cell.
- Skip rows with an empty `Item` cell. A table before the first `## ` heading is an error.
- Keep the parser pure: `parseWardrobeMarkdown(text): { rows, warnings }`. Each row has its line number.
- The import function takes `(itemService, rows, { category, dryRun })`. It writes through `ItemService.create` only.
- Skip a row when an item with the same category, section and name (no regard to case) exists already. So a second run adds nothing.
- Print a summary: rows read, items made, rows skipped, warnings. Exit code 1 when a row fails the validation, after it tried all rows.
- `--dry-run` prints what it would do and writes nothing.
- A bad argument prints the usage and gives exit code 2.

## Contract: PWA

- `static/manifest.webmanifest`: name, short name, `start_url: "/"`, `display: "standalone"`, the theme colors that `src/app.html` uses, icons 192 and 512 px, and one maskable icon. Add a shortcut "Add item" to `/add`.
- Icons: make them with a small script in `scripts/` that uses `sharp`, and commit the PNG files. A flat Metro-style tile with a simple mark. Also `static/icons/icon-192.png` for the apple touch icon.
- `src/service-worker.ts`: SvelteKit registers it by itself. Cache the build files and the static files on install (`build` and `files` from `$service-worker`). Serve them cache-first. Send every other request to the network with no cache. Never cache `/mcp`, `/auth/`, `/photos/` or a page. Delete old caches on activate.
- There is no offline mode in v1.

## Contract: Docker

- `Dockerfile`: multi-stage on `node:22-slim`.
  - Build stage: `npm ci`, `npm run build`, then `npm prune --omit=dev`. `better-sqlite3` and `sharp` have prebuilt binaries for `linux-x64` and `linux-arm64` glibc. If `npm ci` must compile, install `python3 make g++` in the build stage only.
  - Run stage: copy `build/`, `node_modules/`, `package.json`, `drizzle/`. Install `fonts-dejavu-core` and `fontconfig` (the contact sheet draws text) and `sqlite3` (backup). Run as the `node` user. `ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/data/fitcheck.db PHOTOS_DIR=/data/photos MIGRATIONS_DIR=/app/drizzle BODY_SIZE_LIMIT=30M`. `VOLUME /data`. `HEALTHCHECK` on `/healthz` with `node -e "fetch(...)"`. `CMD ["node", "build"]`.
- `docker-compose.yml`: one service, `./data:/data`, `env_file: .env`, port 3000, `restart: unless-stopped`.
- `.dockerignore`: `node_modules`, `.svelte-kit`, `build`, `data`, `.env`, `.git`.

## Contract: README and deploy doc

`README.md`, short: what fitcheck is, a screenshot placeholder line, quick start for dev, the commands, links to `ARCHITECTURE.md`, `docs/deploy.md` and `docs/mcp-auth.md`, license line (ask in your report which license: do not pick one).

`docs/deploy.md`:

1. Docker compose steps.
2. The `.env` values for production, from `.env.example`. `DEV_AUTH_BYPASS` must be absent.
3. A reverse proxy note: HTTPS, `ORIGIN` must equal the public URL, upload size limit of the proxy at 30 MB or more.
4. Pocket ID: the web client (callback `${ORIGIN}/auth/callback`). Point to `docs/mcp-auth.md` for the MCP client.
5. Backup: `sqlite3 /data/fitcheck.db ".backup '/data/backup/fitcheck.db'"`, then copy that file and `/data/photos`. Say why a plain file copy of the live database is not safe (WAL mode). Give a restic example line, because the host uses restic.
6. Restore steps.
7. The first import: `docker compose exec fitcheck npm run import:markdown` does not work in the image (no `tsx`, no `scripts/`). Give the way that works: run the import on a machine with the repo, with `DATABASE_PATH` set to a copy of the database, or before the first deploy.

## Acceptance criteria

1. Tests in `src/lib/server/import/`: the example above, columns in another order, a missing optional column, an unknown column, the color split, each status form, markdown marks in cells, an escaped pipe, two sections, a table before a heading, rows with an empty item cell, Windows line ends.
2. Tests of the import function with `createFakeServices()`: makes items, a second run makes none, dry run makes none, a bad row counts as failed and the other rows still go in.
3. Run the script against a temp database with the real stub service: it must fail with a clear "not implemented" message, not a stack trace. Then run it with `--dry-run`: it must work, because a dry run needs no writes. (A dry run can skip the "exists already" check when `search` is not implemented, with a warning.)
4. `npm run build` gives `build/client/service-worker.js`. `npm run check` passes with the service worker types (use the triple-slash references that the SvelteKit docs give for service workers).
5. `docker build .` passes if Docker is available. If it is not, say so in your report, and check each `COPY` path by hand.
6. No file outside "Files you own" changes.
7. `npm run check`, `npm run lint`, `npm run test` and `npm run build` pass.
