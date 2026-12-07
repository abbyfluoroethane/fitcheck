# Deploy

This page shows how to run fitcheck with Docker compose, back it up and restore it.

## 1. Run with Docker compose

1. Copy the config: `cp .env.example .env`.
2. Edit `.env` (see the next section).
3. Make the data directory. The container runs as user `node` (uid 1000): `mkdir -p data && sudo chown 1000:1000 data`.
4. Start: `docker compose up -d --build`.
5. Check: `curl localhost:3000/healthz`.

The app applies the database migrations when it starts. The `data/` directory holds the database (`fitcheck.db`) and the photos (`photos/`).

## 2. Production `.env`

| Name                                                     | Value                                                                                  |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `ORIGIN`                                                 | The public URL, with `https`, no trailing slash                                        |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`    | From the Pocket ID web client                                                          |
| `OIDC_ALLOWED_SUBS`                                      | Your Pocket ID user id. Required: empty lets nobody in, unless `OIDC_ALLOW_ANY_USER=1` |
| `SESSION_SECRET`                                         | Make one with `openssl rand -base64 32`                                                |
| `MCP_API_TOKEN`                                          | Optional. A static token for clients that have no OAuth                                |
| `MCP_RESOURCE`, `MCP_OAUTH_AUDIENCE`, `MCP_OAUTH_SCOPES` | Optional. See [mcp-auth.md](mcp-auth.md)                                               |

Do not set `DEV_AUTH_BYPASS`. The server refuses to start when it is `1` in production. The image already sets `DATABASE_PATH`, `PHOTOS_DIR`, `MIGRATIONS_DIR`, `PORT` and `BODY_SIZE_LIMIT` (30 MB).

## 3. Reverse proxy

- Serve the app over HTTPS. Claude and the login need it.
- `ORIGIN` must equal the public URL exactly. If it differs, form posts fail.
- Set the upload limit of the proxy to 30 MB or more. For nginx: `client_max_body_size 30m;`.
- Pocket ID and fitcheck must be reachable from the internet, because Claude connects from the Anthropic network.

## 4. Pocket ID

Web login: make an OIDC client in Pocket ID. Set the callback URL to `${ORIGIN}/auth/callback`. Put the client ID and secret in `.env`.

MCP: see [mcp-auth.md](mcp-auth.md). It uses a separate client.

## 5. Backup

The database runs in WAL mode. Recent writes can sit in the `-wal` file. A plain file copy of the live database can miss them or give a broken copy. Use the SQLite backup command:

```sh
docker compose exec fitcheck sqlite3 /data/fitcheck.db ".backup '/data/backup/fitcheck.db'"
```

(Make the directory first: `mkdir -p data/backup`.) Then copy `data/backup/fitcheck.db` and `data/photos/`. With restic:

```sh
restic -r <repo> backup data/backup/fitcheck.db data/photos
```

## 6. Restore

1. Stop the app: `docker compose down`.
2. Put the backup database at `data/fitcheck.db`. Delete `data/fitcheck.db-wal` and `data/fitcheck.db-shm` if they exist.
3. Put the photo files in `data/photos/`.
4. Fix the owner: `sudo chown -R 1000:1000 data`.
5. Start: `docker compose up -d`.

With restic: `restic -r <repo> restore latest --target /tmp/restore`, then copy the files as in steps 2 and 3.

## 7. First import

`docker compose exec fitcheck npm run import:markdown` does not work. The image has no `tsx` and no `scripts/`. Import on a machine that has the repo:

1. Export each category from Outline as markdown. One file for each category.
2. Run `npm install` in the repo.
3. Point the import at a database copy, not the live one: `DATABASE_PATH=/tmp/fitcheck.db PHOTOS_DIR=/tmp/photos npm run import:markdown -- tops.md --category tops --dry-run`.
4. Run it again with no `--dry-run`, once for each category.
5. Stop the app. Copy `/tmp/fitcheck.db` to `data/fitcheck.db`. Start the app.

Better: run the import before the first deploy, with `DATABASE_PATH=./data/fitcheck.db`, then start the container.
