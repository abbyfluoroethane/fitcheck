# C: MCP tools and MCP auth

Suggested model: opus.

## Goal

Implement the seven MCP tool handlers, and the check of Pocket ID access tokens for `/mcp`. The endpoint, the transport, the static token and the 401 response work already.

## Files you own

```text
src/lib/server/mcp/**            (schemas.ts, tools.ts, server.ts, server.test.ts, new files)
src/lib/server/mcp-auth.ts
src/lib/server/mcp-auth.test.ts
src/routes/mcp/+server.ts
src/routes/.well-known/**
docs/mcp-auth.md                 (add a section "Implementation notes" at the end. Do not rewrite the rest)
```

## Files to read

```text
ARCHITECTURE.md
docs/mcp-auth.md                 read all of it first
src/lib/shared/types.ts
src/lib/server/items.ts, photos.ts, services.ts, errors.ts, env.ts
src/lib/server/testing/fakes.ts  createFakeServices(), TINY_JPEG
```

## Contract: tools

Tool names and input shapes are in `src/lib/server/mcp/schemas.ts`. They are frozen. You can split `tools.ts` into one file per tool.

Every handler calls only `services.items` and `services.photos`. Map snake_case inputs to the camelCase service inputs in one mapper, and items to snake_case outputs in one mapper.

| Tool            | Result                                                                                                                                                                                                                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `search_items`  | One text block of JSON: `{ "total": n, "returned": n, "items": [...] }`. `total` comes from `items.count`. Each row is compact: `id`, `category`, `section`, `name`, `color`, `color_secondary`, `brand`, `size`, `status`, `tags`, `has_photo`, and `archived: true` only when archived. No images                                                        |
| `get_item`      | A text block with all fields of the item as JSON (snake_case, with `photo_count`), then an image block: `{ type: "image", data: <base64>, mimeType: "image/jpeg" }` from `photos.readMcpJpeg`. When the item has no photo, a text block says so and there is no image block                                                                                |
| `contact_sheet` | Find the items: `ids` through `items.getMany`, or the filters through `items.search` with limit 20. Then `photos.contactSheet`. Result: an image block with the JPEG, then a text block that maps each position to id and name, one line each: `1. <name> (<id>)`. Say in the text when the filters matched more than 20 items, and which ids were unknown |
| `create_item`   | The new item as JSON                                                                                                                                                                                                                                                                                                                                       |
| `update_item`   | The changed item as JSON                                                                                                                                                                                                                                                                                                                                   |
| `archive_item`  | The archived item as JSON                                                                                                                                                                                                                                                                                                                                  |
| `list_sections` | JSON from `items.listSections`, plus the status values and the tag list from `items.listTags`                                                                                                                                                                                                                                                              |

Rules:

- `NotFoundError` and `ValidationError` become a result with `isError: true` and the message as text. Other errors: log them on the server and return `isError: true` with a short general message.
- `contact_sheet` with no `ids` and no match returns a text result that says so. It is not an error.
- `contact_sheet` with both `ids` and filters uses `ids`.
- Keep the text blocks small. Use compact JSON for `search_items`.
- Keep the tool descriptions short and exact. Claude reads them to choose a tool.
- There is no delete tool and no photo upload tool in v1.

## Contract: auth

The exported functions of `src/lib/server/mcp-auth.ts` are frozen. Implement `verifyOAuthToken` with `jose`:

1. Find `jwks_uri` in `${issuer}/.well-known/openid-configuration`. Cache the result and the `createRemoteJWKSet` set for the life of the process.
2. `jwtVerify` with `issuer: env.oidc.issuer` and `audience: env.mcp.audiences`. A small clock tolerance (30 s) is fine.
3. Refuse a token with no `exp`.
4. When `env.oidc.allowedSubs` is not empty and `sub` is not in it: `{ ok: false, status: 403, error: 'insufficient_scope', ... }`.
5. A token that fails gives `{ ok: false, status: 401, error: 'invalid_token', description }`. Do not put token content in the description.
6. A network error to the issuer gives 401 `invalid_token` with a general description, and a log line on the server. It must not throw.
7. On success: `principal` with `kind: 'oauth'`, `subject`, `clientId` (claim `client_id` or `azp`), `scopes` (claim `scope` split on spaces, or the `scp` list).

Make the key source injectable so tests need no network. For example, an optional third parameter of `verifyOAuthToken` that gives the key set. An added optional parameter is not a contract change.

Do not add a token issuer, a registration endpoint or a login page. Pocket ID is the authorization server.

## Acceptance criteria

1. Tool tests with `createFakeServices()` and the `rpc` helper pattern of `server.test.ts` (requests go through `handleMcpRequest`, so the zod input check runs). At least:
   - `search_items`: filters reach the service, rows are compact, `total` is right when `limit` cuts the list, archived items show only with `include_archived`.
   - `get_item`: an item with a photo gives a text block and an image block with `mimeType: "image/jpeg"` and base64 that decodes to `TINY_JPEG`. An item with no photo gives no image block. An unknown id gives `isError: true`.
   - `contact_sheet`: by ids and by filters. The text block maps positions to ids. 21 ids fail the input check. Unknown ids show in the text.
   - `create_item`, `update_item`, `archive_item`: the change shows in a later `get_item`. Bad input gives `isError: true` with the field name in the text.
   - `update_item` with only `id` and `status` changes only the status.
   - `list_sections`: six categories, counts match.
2. Auth tests with an RSA or EC key pair made in the test (`jose.generateKeyPair`, `SignJWT`, a local key set). At least:
   - A good token passes and gives the right principal.
   - Wrong issuer, wrong audience, expired, no `exp`, bad signature, and a token signed with `alg: none` all give 401 `invalid_token`.
   - `aud` as a list that contains the resource passes.
   - `MCP_OAUTH_AUDIENCE` with two values accepts both.
   - A `sub` outside `OIDC_ALLOWED_SUBS` gives 403.
   - The static token still passes when the issuer is set.
   - The 401 response has `resource_metadata` and `scope` in `WWW-Authenticate`.
3. A manual check with `npm run build`, then `MCP_API_TOKEN=test PORT=3999 ORIGIN=http://localhost:3999 node build`: `curl` shows 401 with no token, and `tools/list` and one `tools/call` with the token. Put the commands in your report.
4. `docs/mcp-auth.md` has a section "Implementation notes" with anything that differs from the plan.
5. No file outside "Files you own" changes.
6. `npm run check`, `npm run lint`, `npm run test` and `npm run build` pass.
