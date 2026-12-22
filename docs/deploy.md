# Deploy

This page shows how to run fitcheck with Docker compose, set it up, back it up and restore it.

## 1. Run with Docker compose

1. Make a `.env` file with one line, the public URL: `echo 'ORIGIN=https://fitcheck.example.com' > .env`.
2. Make the data directory. The container runs as user `node` (uid 1000): `mkdir -p data && sudo chown 1000:1000 data`.
3. Start: `docker compose up -d --build`.
4. Check: `curl localhost:3000/healthz`.
5. Find the setup link in the log: `docker compose logs fitcheck`. The line starts with `fitcheck setup: open`.
6. Open the link in your browser and follow the steps.

The app applies the database migrations when it starts. The `data/` directory holds the database (`fitcheck.db`) and the photos (`photos/`).

## 2. First start

Until setup is complete, every page except the setup wizard sends you to `/setup`. The wizard needs the setup link, so a visitor who finds the server first cannot set it up.

- The server makes a new link each time it starts, until setup is complete. Only a hash of the token goes in the database. An old link stops working after a restart.
- To choose the token yourself, set `SETUP_TOKEN` (22 characters or more).
- The wizard steps: public URL, Pocket ID server, login client, sign in, Claude connector, done.
- The sign-in step stores the Pocket ID user you sign in with as the first admin (`OIDC_ALLOWED_SUBS`).
- When you finish, the server deletes the token. The link never works again. `/setup` then needs a normal sign-in, and it is the Settings page.
- `/healthz` and `/mcp` work during setup. `/mcp` accepts `MCP_API_TOKEN` if you set it. OAuth tokens work after the Pocket ID steps.
- The server makes and stores a `SESSION_SECRET` on the first start, unless you set one.

An install that sets the full login config in env vars (`OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `SESSION_SECRET` and `OIDC_ALLOWED_SUBS`) skips the wizard. The server marks setup complete when it starts.

## 3. Env vars

All settings except `ORIGIN` are optional. The wizard stores the values in the `setting` table of the database. An env var wins over a stored value, and the wizard shows it as read-only.

| Name                                                  | Value                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `ORIGIN`                                              | Required. The public URL, with `https`, no trailing slash                                                                            |
| `SETUP_TOKEN`                                         | Optional. A setup token of your choice                                                                                               |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET` | Optional. From the Pocket ID web client                                                                                              |
| `OIDC_ALLOWED_SUBS`                                   | Optional. Pocket ID user ids of the admins. Empty lets nobody in, unless `OIDC_ALLOW_ANY_USER=1`                                     |
| `OIDC_ALLOW_ANY_USER`                                 | Optional. `1` lets every Pocket ID user in, each with their own closet. Admins can switch it in Settings                             |
| `REMBG_URL`                                           | Optional. Base URL of a rembg server. `docker-compose.yml` sets it to the `rembg` service                                            |
| `SESSION_SECRET`                                      | Optional. 32 characters or more. Make one with `openssl rand -base64 32`                                                             |
| `MCP_API_TOKEN`                                       | Optional. A static token for clients that have no OAuth                                                                              |
| `MCP_RESOURCE`                                        | Optional. See [mcp-auth.md](mcp-auth.md)                                                                                             |
| `TZ`                                                  | Optional. Your time zone, for example `America/Los_Angeles`. It sets the day that "last worn" and a new measurement get. Default UTC |

Do not set `DEV_AUTH_BYPASS`. The server refuses to start when it is `1` in production. The image already sets `DATABASE_PATH`, `PHOTOS_DIR`, `MIGRATIONS_DIR`, `PORT` and `BODY_SIZE_LIMIT` (30 MB).

The database holds the stored secrets as plain text. Protect `data/` and the backups like `.env`.

## 4. Reverse proxy

- Serve the app over HTTPS. Claude and the login need it.
- `ORIGIN` must equal the public URL exactly. If it differs, form posts and the sign-in fail. The wizard warns you on its public URL step.
- Set the upload limit of the proxy to 30 MB or more. For nginx: `client_max_body_size 30m;`.
- fitcheck must be reachable from the internet, because Claude connects from the Anthropic network. Pocket ID needs to be reachable only from your browser.

## 5. Pocket ID

The wizard shows what to make in Pocket ID, with copy buttons.

Web login: make an OIDC client in Pocket ID. Set the callback URL to `${ORIGIN}/auth/callback`. Keep it a confidential client. Paste the client ID and secret in the wizard, or put them in `.env`.

MCP: nothing to make in Pocket ID. fitcheck is its own OAuth server for Claude. See [mcp-auth.md](mcp-auth.md).

## 6. Backup

The database runs in WAL mode. Recent writes can sit in the `-wal` file. A plain file copy of the live database can miss them or give a broken copy. Use the SQLite backup command:

```sh
docker compose exec fitcheck sqlite3 /data/fitcheck.db ".backup '/data/backup/fitcheck.db'"
```

(Make the directory first: `mkdir -p data/backup`.) Then copy `data/backup/fitcheck.db` and `data/photos/`. With restic:

```sh
restic -r <repo> backup data/backup/fitcheck.db data/photos
```

## 7. Restore

1. Stop the app: `docker compose down`.
2. Put the backup database at `data/fitcheck.db`. Delete `data/fitcheck.db-wal` and `data/fitcheck.db-shm` if they exist.
3. Put the photo files in `data/photos/`.
4. Fix the owner: `sudo chown -R 1000:1000 data`.
5. Start: `docker compose up -d`.

With restic: `restic -r <repo> restore latest --target /tmp/restore`, then copy the files as in steps 2 and 3.

## 8. First import

`docker compose exec fitcheck npm run import:markdown` does not work. The image has no `tsx` and no `scripts/`. Import on a machine that has the repo:

1. Export each category from Outline as markdown. One file for each category.
2. Run `npm install` in the repo.
3. Point the import at a database copy, not the live one: `DATABASE_PATH=/tmp/fitcheck.db PHOTOS_DIR=/tmp/photos npm run import:markdown -- tops.md --category tops --dry-run`.
4. Run it again with no `--dry-run`, once for each category.
5. Stop the app. Copy `/tmp/fitcheck.db` to `data/fitcheck.db`. Start the app.

Better: run the import before the first deploy, with `DATABASE_PATH=./data/fitcheck.db`, then start the container.

## Users

Each user has their own closet: items, photos, tags and Claude connections. Nobody sees another user's items.

- The users in `OIDC_ALLOWED_SUBS` are admins. Only admins see the login settings, the users and the static MCP token in Settings, and only admins can run the setup wizard.
- With `OIDC_ALLOW_ANY_USER=1` (or the switch in Settings), every other user of your Pocket ID can sign in too. They get an empty closet. Turn it on only when your Pocket ID does not let strangers make an account.
- The static token (`MCP_API_TOKEN`) acts as the first admin.
- The items from before multi-user support belong to the first admin. When `OIDC_ALLOWED_SUBS` comes from an env var, the server gives them to the first admin when it starts.
- The markdown import gives its items to `IMPORT_OWNER`, else to the first admin.

## Background removal

`docker-compose.yml` runs [rembg](https://github.com/danielgatis/rembg) next to fitcheck, and sets `REMBG_URL=http://rembg:7000`. fitcheck sends each new photo to rembg and keeps both files: the original and the cutout. The grid and Claude see the cutout on a white background.

- The first photo after a start is slow: rembg loads its model, and the first time it downloads it (179 MB for the default `isnet-general-use`) into the `rembg-models` volume.
- fitcheck asks rembg for `isnet-general-use`. rembg's own default, `bria-rmbg`, is a 1 GB model that needs several GB of memory. Set `REMBG_MODEL` to pick another model, for example `u2net` or `birefnet-general-lite`.
- When rembg fails or is down, the photo saves with its background.
- On the item screen, the photo menu removes the background of an older photo, or puts it back.
- To turn it off, remove the `rembg` service and the `REMBG_URL` line from `docker-compose.yml`.
