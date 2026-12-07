# D: web login, app shell, grid

Suggested model: sonnet.

## Goal

1. The Pocket ID login for the web UI.
2. The app shell: layout, navigation, sign out, error page.
3. The grid screen at `/`: one pivot pane per category, photo tiles, filters.

## Files you own

```text
src/lib/server/auth.ts
src/lib/server/auth.test.ts
src/routes/auth/**
src/routes/+layout.svelte
src/routes/+layout.server.ts
src/routes/+error.svelte
src/routes/+page.svelte
src/routes/+page.server.ts
src/lib/components/shell/**
src/lib/components/grid/**
src/lib/grid/**                  (logic of the grid in .ts files, with tests)
src/app.css                      (add below the marked line only)
```

## Files to read

```text
ARCHITECTURE.md
node_modules/fluorokit/README.md, node_modules/fluorokit/dist/base.css
src/hooks.server.ts              how the session gate calls auth.ts
src/lib/server/env.ts            oidc, sessionSecret, origin, devAuthBypass
src/lib/shared/types.ts, sections.ts
src/lib/server/items.ts, services.ts
src/lib/server/testing/fakes.ts
src/lib/components/ui/**
```

## Contract: login

The exported names and signatures of `src/lib/server/auth.ts` are frozen. Implement the four functions. Keep `isPublicPath` as it is.

- Use `openid-client` v6: `discovery`, `buildAuthorizationUrl`, `authorizationCodeGrant`, with PKCE (`S256`), `state` and `nonce`. Scopes: `openid profile email`.
- The callback URL is `${ORIGIN}/auth/callback`.
- Cache the discovery result for the life of the process.
- `beginLogin` stores state, nonce, PKCE verifier and `returnTo` in `LOGIN_COOKIE` (httpOnly, sameSite lax, path `/auth`, 10 minutes). Sign or encrypt the cookie with `SESSION_SECRET`.
- `returnTo` must be a path on this site: it starts with one `/` and not with `//` or `/\`. Otherwise use `/`.
- `completeLogin` checks `OIDC_ALLOWED_SUBS` when it is not empty.
- The session is a JWT (HS256, `jose`, key `SESSION_SECRET`) in `SESSION_COOKIE` with `sub`, `name`, `email` and an expiry of `SESSION_MAX_AGE`. Cookie: httpOnly, sameSite lax, path `/`, `secure` when `ORIGIN` starts with `https://`.
- `getSessionUser` gives null for a missing, expired or bad cookie. It does not throw.
- When `DEV_AUTH_BYPASS` is off and `SESSION_SECRET`, `OIDC_ISSUER`, `OIDC_CLIENT_ID` or `OIDC_CLIENT_SECRET` is missing, `beginLogin` throws an `Error` that names the missing variable. `/auth/login` then shows that text with status 500.
- With `DEV_AUTH_BYPASS=1`, `/auth/login` redirects to `returnTo` and makes no call to Pocket ID.
- `/auth/callback` shows a plain error page with a "Try again" link when the login fails. It does not show token content.
- `/auth/logout` is a POST. It clears the session cookie and redirects to `/`.

Keep the cookie and token logic in functions that take plain values (cookie text, secret, clock), so tests need no SvelteKit event and no network.

## Contract: shell

- `+layout.server.ts` gives `user` (from `locals.user`) to the pages.
- The layout has the app name, a link to the grid (`/`), a clear "add" action that goes to `/add`, and a sign out form. On a phone, the add action is within reach of a thumb.
- `+error.svelte` shows the status and the message.
- Keep `<link rel="icon">` and the `app.css` import in the layout.

## Contract: grid

- The URL holds the state: `/?category=<category>&section=<text>&color=<text>&tag=<name>&status=<status>&archived=1`. No parameter: the first category.
- `load` calls `items.listSections()`, `items.listTags()`, `items.listColors()` and `items.search({ category, section, color, tag, status, includeArchived, limit: 500 })`.
- A top-level fluorokit `Pivot` picks the category (lowercase labels). A change of the pivot goes to the new URL with `goto`, and keeps no filter from the old category.
- Filters: section (the sections of the category with their counts), color, tag, status, and a switch for archived items. Each filter change goes to a new URL. A "clear" action removes all filters.
- Tiles: `fk-tile-grid` with one `fk-tile` link per item to `/items/<id>`. The tile shows the thumb (`photoUrl(item.primaryPhotoId, 'thumb')`, `loading="lazy"`, `object-fit: cover`) with the name at the bottom left. An item with no photo gets a color tile with the name. Show the status in a small way (for example a badge for `donate`). Show archived items dimmed.
- An empty result shows a short text and a link to `/add?category=<category>`.
- Group the tiles by section, with the section name as a heading, when no section filter is set.
- Put the mapping from URL to filters, and from filters to URL, in `src/lib/grid/` as plain functions.

## Acceptance criteria

1. Tests in `src/lib/server/auth.test.ts`: session token round trip, an expired token, a token signed with another secret, a changed token, `returnTo` cleaning (`/items/1`, `//evil.example`, `https://evil.example`, `/\evil`, empty), the allowed subs check, and the missing variable error.
2. Tests in `src/lib/grid/`: URL to filters and back, bad parameter values fall back to defaults, and grouping by section in the order of `listSections`.
3. A test of the `load` function of the grid with `createFakeServices()`. Export a function that takes `(services, url)` so the test needs no SvelteKit event.
4. Manual check with `DEV_AUTH_BYPASS=1 npm run dev`: the page loads at a phone width and at a desktop width, the pivot changes the category, the filters change the URL. Take a screenshot if you have a browser tool. Say in your report what you looked at.
5. With `DEV_AUTH_BYPASS` off and no OIDC variables, `GET /` redirects to `/auth/login`, and that page names the missing variable.
6. No file outside "Files you own" changes.
7. `npm run check`, `npm run lint`, `npm run test` and `npm run build` pass.

## Not verified by you

You have no Pocket ID to test with. Say so in your report. Write down the exact Pocket ID client settings that the code needs (callback URL, scopes, PKCE).
