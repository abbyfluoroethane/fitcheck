# MCP auth

This document gives the auth design of the `/mcp` endpoint and the setup steps.

## Decision

fitcheck is its own OAuth authorization server for MCP clients, and the resource server of `/mcp`. Pocket ID stays the login of the web UI: the user signs in with Pocket ID, then approves the client on a fitcheck page. The connection sees only that user's closet. This is the same design as OPAL.

`/mcp` accepts a request in three cases:

| Case               | When                                                                    | Use                                                                            |
| ------------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| OAuth access token | The bearer token belongs to a connection that is not revoked or expired | claude.ai, Claude Desktop, Claude mobile, Claude Code                          |
| Static token       | The bearer token equals `MCP_API_TOKEN`                                 | Local tests, other clients                                                     |
| Bypass             | `DEV_AUTH_BYPASS=1`                                                     | Local dev only. The server refuses to start with it when `NODE_ENV=production` |

An OAuth access token also needs the user who approved it to be in `OIDC_ALLOWED_SUBS` (or `OIDC_ALLOW_ANY_USER=1`). A user removed from the list loses access at once, with HTTP 403.

## The flow

1. Claude sends a request to `/mcp` with no token. fitcheck answers HTTP 401:

   ```http
   WWW-Authenticate: Bearer resource_metadata="https://<origin>/.well-known/oauth-protected-resource/mcp"
   ```

2. Claude reads the protected resource metadata (RFC 9728). `authorization_servers` is fitcheck itself.
3. Claude reads `/.well-known/oauth-authorization-server` (RFC 8414) and registers at `/oauth/register` (dynamic client registration, RFC 7591).
4. Claude opens `/oauth/authorize` in the browser, with PKCE S256. The owner signs in with Pocket ID when there is no session, then clicks Approve.
5. fitcheck sends the browser back to Claude with a code. Claude trades the code for an access token and a refresh token at `/oauth/token`.
6. Claude sends `Authorization: Bearer <access token>` to `/mcp`. Before the token expires, Claude gets a new pair with the refresh token.

## What is stored

The code is in `src/lib/server/oauth.ts`.

- Client: nothing. The client id is a signed payload that holds the client name and the redirect URIs.
- Code: nothing. It is a signed payload that lives 60 seconds. A map in the process makes it single use. fitcheck runs as one process.
- Connection: one row in `mcp_grant`. It holds the client name, the redirect URI, the user, and the SHA-256 hash of the current access token. The raw token is never stored.
- Refresh token: a signed payload bound to the row and to the current token hash. A refresh replaces the hash, so every earlier refresh token stops working. A disconnect stops them all.

The signed payloads are HS256 JWTs. The key is derived from `SESSION_SECRET`, so a session cookie can never pass as an OAuth payload. A new `SESSION_SECRET` ends every connection.

| Item          | Lifetime   |
| ------------- | ---------- |
| Code          | 60 seconds |
| Access token  | 24 hours   |
| Refresh token | 30 days    |

Access tokens start with `fc_`, so a leaked token is easy to recognize.

## Rules

- Public clients only: `token_endpoint_auth_method` is `none`. PKCE with `S256` is required.
- A redirect URI must use `https`, or `http` on `localhost`, `127.0.0.1` or `[::1]` (Claude Code's local listener). No fragment, no user info.
- A bad client id or a redirect URI that is not registered shows an error on fitcheck and never redirects. Other problems go back to the client's redirect URI with an `error`.
- `/oauth/register` and `/oauth/token` are public paths. `/oauth/authorize` needs a session.
- SvelteKit's cross-site form check is off, because Claude's servers post the token form with no `Origin` header. `src/lib/server/csrf.ts` runs the same check in `hooks.server.ts`, except on `/oauth/token`. That path reads no cookie, so a forged post gains nothing.

## Setup

1. Make sure that fitcheck is reachable over https from the internet. Claude connects from the Anthropic network (`160.79.104.0/21`).
2. In claude.ai, open Customize > Connectors > Add custom connector. Paste the MCP URL (`https://<origin>/mcp`).
3. Leave the OAuth client ID and secret empty. Claude registers itself.
4. Connect. Sign in with Pocket ID if fitcheck asks, then click Approve.

For Claude Code: `claude mcp add --transport http fitcheck https://<origin>/mcp`, then `/mcp` in Claude Code to connect.

Nothing is set up in Pocket ID for MCP. The Pocket ID client of the web login is enough.

## Manage connections

Settings > Claude connector lists each connected client, with when it connected and when it was last used. Disconnect ends its access token and refresh token at once. To connect again, use Connect in Claude.

## Where the code is

| File                                                  | Content                                                        |
| ----------------------------------------------------- | -------------------------------------------------------------- |
| `src/lib/server/oauth.ts`                             | Registration, codes, tokens, refresh, connections, AS metadata |
| `src/lib/server/mcp-auth.ts`                          | The three cases, the 401 response, the resource metadata       |
| `src/lib/server/csrf.ts`                              | The cross-site form check                                      |
| `src/routes/mcp/+server.ts`                           | Auth, then the MCP SDK                                         |
| `src/routes/oauth/register`, `src/routes/oauth/token` | The endpoints that the client calls                            |
| `src/routes/oauth/authorize`                          | The approval page                                              |
| `src/routes/.well-known/`                             | The resource metadata and the authorization server metadata    |

## History

Until 0.1.0-beta.2, Pocket ID was the authorization server and `/mcp` checked Pocket ID JWT access tokens. Pocket ID has no dynamic client registration, so each Claude client had to be made in Pocket ID by hand, with an API resource. That design was never run end to end. It was replaced by this one, which works the same as OPAL.
