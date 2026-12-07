# MCP auth

This document gives the auth design of the `/mcp` endpoint, the facts behind it, and the setup steps.

Date of the research: 2026-12-07.

## Decision

`/mcp` is an OAuth protected resource. Pocket ID is the authorization server. fitcheck does not run its own authorization server.

`/mcp` accepts a request in three cases:

| Case               | When                                                                  | Use                                                                            |
| ------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| OAuth access token | The bearer token is a JWT from Pocket ID that passes the checks below | claude.ai, Claude Desktop, Claude mobile                                       |
| Static token       | The bearer token equals `MCP_API_TOKEN`                               | Local tests, other clients                                                     |
| Bypass             | `DEV_AUTH_BYPASS=1`                                                   | Local dev only. The server refuses to start with it when `NODE_ENV=production` |

The checks on an OAuth access token:

1. The signature is good. The keys come from the `jwks_uri` of the Pocket ID metadata.
2. `iss` equals `OIDC_ISSUER`.
3. `aud` contains one of the `MCP_OAUTH_AUDIENCE` values. The default is `${ORIGIN}/mcp`.
4. `exp` is in the future.
5. `sub` is in `OIDC_ALLOWED_SUBS`, unless `OIDC_ALLOW_ANY_USER=1`. An empty list refuses every token.

A request that fails gets HTTP 401 before the MCP SDK runs:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer resource_metadata="https://<origin>/.well-known/oauth-protected-resource/mcp", scope="openid"
```

A bad token also gets `error="invalid_token"` in that header.

The server gives the protected resource metadata (RFC 9728) at two public URLs:

- `/.well-known/oauth-protected-resource/mcp`
- `/.well-known/oauth-protected-resource`

```json
{
	"resource": "https://<origin>/mcp",
	"authorization_servers": ["https://<pocket-id>"],
	"scopes_supported": ["openid"],
	"bearer_methods_supported": ["header"]
}
```

Claude registers with Pocket ID in one of two ways. Path 1 is the recommended start, because it has fewer unknowns.

- Path 1: a static client. Abby makes an OIDC client in Pocket ID and types its client ID into the Claude connector dialog.
- Path 2: a Client ID Metadata Document (CIMD). Pocket ID reads the details of Claude from a URL that Anthropic hosts.

Dynamic Client Registration (DCR) is not possible. Pocket ID does not have it.

## Confidence

| Part                                                                  | Confidence     | Why                                                  |
| --------------------------------------------------------------------- | -------------- | ---------------------------------------------------- |
| What Claude needs from the server (401, metadata, PKCE, callback URL) | High           | Stated in the Claude connector docs                  |
| Pocket ID has no DCR                                                  | High           | Read in the Pocket ID source and its tests           |
| Pocket ID gives JWT access tokens with the resource as `aud`          | Medium to high | Read in the source. Not run against a live Pocket ID |
| The full flow from claude.ai to fitcheck with Pocket ID               | Medium         | No one ran it yet. See "Not verified"                |

## Facts: what Claude needs

Source: [Authentication for connectors](https://claude.com/docs/connectors/building/authentication), [Lazy authentication](https://claude.com/docs/connectors/building/lazy-authentication), [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/add-unlisted).

- Claude starts the sign-in only on an HTTP 401 with a `WWW-Authenticate` header. A 200 with a tool error does not start it.
- Claude finds the authorization server in the protected resource metadata. The `resource` value must equal the MCP URL that the user typed, path included.
- Claude uses only the first entry of `authorization_servers`.
- The authorization server must give its metadata as RFC 8414 or as OpenID Connect Discovery.
- Claude always sends PKCE with `S256`.
- The callback URL of claude.ai, Claude Desktop, Claude mobile and Cowork is `https://claude.ai/api/mcp/auth_callback`.
- Claude Code uses a loopback callback: `http://localhost:<port>/callback` and `http://127.0.0.1:<port>/callback`.
- Claude asks for the scopes in the `scope` value of the 401 header. With no `scope` value, it asks for `scopes_supported` of the resource metadata. It adds `offline_access` when the authorization server lists it.
- Claude registers in one of three ways: CIMD, DCR, or a client ID that the user types. The dialog names them "Use Claude's published identity", "Register automatically" and "Use your own OAuth client". The client secret is optional.
- Claude uses CIMD only when the authorization server metadata has `client_id_metadata_document_supported: true` and `none` in `token_endpoint_auth_methods_supported`.
- A fixed API key in a request header is in beta for a limited set of organizations. Do not plan on it for claude.ai.
- The requests come from the Anthropic network (`160.79.104.0/21`), not from the browser. Pocket ID and fitcheck must be reachable from the internet.

## Facts: what Pocket ID has

Source: the Pocket ID source at commit `35881c5` (version 2.19.2), <https://github.com/pocket-id/pocket-id>. File paths are in that repo.

- No DCR. The discovery document has no `registration_endpoint`. A test asserts this (`backend/internal/oidc/discovery_handler_test.go`).
- Discovery lists `code_challenge_methods_supported: ["plain", "S256"]` and token endpoint auth methods `client_secret_basic`, `client_secret_post`, `none` (`backend/internal/oidc/discovery_handler.go`).
- Public clients exist. They use PKCE and have no secret.
- RFC 8414 metadata: since v2.14.0 (CHANGELOG).
- Access tokens are JWTs that follow RFC 9068: since v2.13.0 (CHANGELOG, `backend/internal/oidc/provider.go`). A resource server can check them with the JWKS (`jwks_uri`).
- APIs: since v2.10.0 ("add OAuth APIs with scoped permissions"). An API has a Resource URI. A client asks for it with the RFC 8707 `resource` parameter. Pocket ID then puts the Resource URI in `aud` (`backend/internal/oidc/api_resource.go`).
- A `resource` that matches no API gets the error `invalid_target`. A client with no access to the API gets `access_denied`.
- A trailing slash on the resource makes no difference (v2.14.0).
- With no `resource` parameter, `aud` is the client ID.
- A token with an identity scope (for example `openid`) also has the issuer in `aud`.
- The standard scopes (`openid`, `profile`, `email`, `groups`, `offline_access`) are permitted together with a resource.
- CIMD: since v2.13.0. It is off until the admin puts a URL pattern in "Allowed metadata document URLs". Discovery then shows `client_id_metadata_document_supported: true`. A CIMD client must support the token auth method `none`.
- An API has a switch "Allow all metadata document clients" (v2.14.0).
- A token introspection endpoint exists (`/api/oidc/introspect`). fitcheck does not use it, because the JWT check needs no client secret and no network call per request.

## Setup: path 1, static client (recommended)

Needs Pocket ID v2.13.0 or later.

1. In Pocket ID, make an OIDC client for Claude. Make it a public client. Set the callback URL to `https://claude.ai/api/mcp/auth_callback`.
2. In Pocket ID, open "APIs" and make an API. Set the Resource URI to the MCP URL, for example `https://fitcheck.example.com/mcp`.
3. In the API, give the Claude client access on behalf of people.
4. In fitcheck, finish the setup wizard at `/setup`. Its Claude connector step shows these steps with copy buttons. Or set `OIDC_ISSUER`, `ORIGIN` and `OIDC_ALLOWED_SUBS` (the Pocket ID user id of Abby) as env vars.
5. In claude.ai, open Customize > Connectors > Add custom connector. Type the MCP URL.
6. Choose "Use your own OAuth client" (or open "Advanced settings") and type the client ID. Leave the secret empty.
7. Connect, and sign in at Pocket ID.

For Claude Code, add the loopback callback URLs to the same client, or use `MCP_API_TOKEN`.

## Setup: path 2, CIMD

Needs Pocket ID v2.14.0 or later.

1. In the Pocket ID settings, add the URL of the Claude metadata document to "Allowed metadata document URLs".
2. Make the API as in path 1. Turn on "Allow all metadata document clients" in the API.
3. In claude.ai, add the connector and choose "Use Claude's published identity".

The URL of the metadata document for claude.ai is not in the docs that this research read. The URL for Claude Code is `https://claude.ai/oauth/claude-code-client-metadata`. To find the claude.ai URL, try the connection one time and read the `client_id` in the Pocket ID log or in its error page.

## Not verified

No one ran these against a live Pocket ID and claude.ai. Work package C tests the token check with keys that the test makes. The first real connection is a manual test.

1. Does claude.ai send the `resource` parameter to Pocket ID? The MCP spec requires it. If it does not, `aud` is the client ID. The fix is a setting, not code: put the client ID in `MCP_OAUTH_AUDIENCE`.
2. Does Pocket ID accept `scope=openid offline_access` together with the resource for this client? The source says yes. If Pocket ID answers `invalid_scope`, change `MCP_OAUTH_SCOPES`.
3. Does the Pocket ID version of Abby have APIs and JWT access tokens? Check that the version is 2.13.0 or later.
4. The exact names of the Pocket ID screens. The names above come from the English text file of the frontend.
5. The CIMD URL of claude.ai (see path 2).

## Why not the other options

- fitcheck as its own authorization server (the SDK has helpers for that): more code and more risk, and it makes a second login system next to Pocket ID.
- Token introspection: needs a client secret in fitcheck and a call to Pocket ID on each request. The JWT check is local.
- Static token only: claude.ai has no general way to send a fixed header yet.

## Where the code is

| File                                               | Content                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/lib/server/mcp-auth.ts`                       | The three cases, the 401 response, the metadata document                                                      |
| `src/routes/mcp/+server.ts`                        | Auth, then the MCP SDK                                                                                        |
| `src/routes/.well-known/oauth-protected-resource/` | The two metadata URLs                                                                                         |
| `src/lib/server/env.ts`                            | `MCP_API_TOKEN`, `MCP_RESOURCE`, `MCP_OAUTH_AUDIENCE`, `MCP_OAUTH_SCOPES`, `OIDC_ISSUER`, `OIDC_ALLOWED_SUBS` |

## Implementation notes

Work package C wrote these notes. They give what the code does where the plan left a choice, or where it differs from the plan.

Token check (`verifyOAuthToken` in `src/lib/server/mcp-auth.ts`):

- The function has an optional third parameter `keySet`, a jose key function. Tests give a local key set, so they need no network. Production leaves it out.
- The server reads `jwks_uri` from `${OIDC_ISSUER}/.well-known/openid-configuration` on the first JWT, then keeps the key set for the life of the process. A failed discovery is not kept, so the next request tries again.
- jose keeps the keys for 10 minutes. A token with an unknown `kid` makes jose read the key set again, at most one time in 30 seconds. So a key rotation in Pocket ID needs no restart.
- jose parses the token before the server asks for a key. Text that is not a JWT never causes a request to Pocket ID.
- The check requires `exp` and `sub`. The plan named only `exp`. A token with no `sub` cannot match `OIDC_ALLOWED_SUBS`, so the server refuses it.
- The clock tolerance is 30 seconds.
- The error description names the claim that failed, for example `"iss"`. It never contains a value from the token.
- When Pocket ID cannot be reached, the result is 401 `invalid_token` with a general description, and the server logs the cause.
- A `sub` outside `OIDC_ALLOWED_SUBS` gets 403 with `error="insufficient_scope"` in `WWW-Authenticate`.
- The discovery request uses the global `fetch` of Node. That `fetch` ignores `HTTPS_PROXY` unless `NODE_USE_ENV_PROXY=1` is set. This matters only when the server must use a proxy to reach Pocket ID.
- The module also exports `resetKeySetsForTests()`. Only tests call it.

Tools (`src/lib/server/mcp/`):

- `mappers.ts` holds all mapping between snake_case MCP names and camelCase service names.
- A `ValidationError` from a service gives field names in snake_case, for example `acquired_on`, so Claude can fix the input.
- `contact_sheet` with ids that are all unknown gives `isError: true`, because there is nothing to show. Some unknown ids give a normal result that lists them.
- `list_sections` returns `{ categories, statuses, tags }`. Each status has its label.
