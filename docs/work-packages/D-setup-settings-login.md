# Package D: setup wizard, settings, login

Suggested model: opus.

## Goal

1. The setup wizard at `/setup`, with no sidebar.
2. The settings screen at `/settings`, in the app shell.
3. A login page and a login error page.

## Files you own

```text
src/routes/setup/**
src/routes/(app)/settings/**
src/routes/auth/**
src/lib/setup/**
src/lib/components/setup/**
src/lib/components/settings/**
src/lib/components/auth/**
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md  docs/mcp-auth.md  docs/deploy.md
src/hooks.server.ts  src/lib/server/setup.ts  src/lib/server/auth.ts  src/lib/server/env.ts
src/lib/server/issuer-check.ts  src/lib/server/settings.ts   (all read-only)
src/routes/setup/+page.server.ts  src/lib/setup/**
src/lib/components/auth/login-form.svelte   (the login-03 block, as installed)
src/lib/components/shared/** (CenteredPage, Brand, Page, PageHeader)
src/lib/components/ui/{card,field,input,input-group,button,alert,badge,progress,separator,item,alert-dialog,switch,toggle-group,spinner,kbd}/
git show afd24ec:src/routes/setup/+page.svelte
git ls-tree --name-only afd24ec src/lib/components/setup/   (the old step screens: read each one)
```

You do not change `src/hooks.server.ts` or `src/lib/server/**`. If the gate or the auth logic blocks you, stop and say so in the report.

## Setup wizard

The server logic in `src/routes/setup/+page.server.ts` works: the `load`, and the actions `next`, `testIssuer`, `saveIssuer`, `saveClient`, `signIn`, `saveOwner`, `generateMcpToken`, `removeMcpToken`, `finish`. Keep it, or move the parts that the settings screen also needs into `src/lib/setup/` with tests.

- Layout: `CenteredPage` with `width="lg"`. One `Card` per step: the title, one line that says what the step is for, the form with `Field` parts, and a footer with Back and the main button of the step.
- Step indicator over the card: write `src/lib/components/setup/step-indicator.svelte`. On a wide screen it is a row of the seven steps with numbers, where done steps show a check and the current step is marked (`aria-current="step"`). On a phone it is "Step 3 of 7", the step title and a `Progress` bar. A done step is a link when setup is complete.
- The seven steps keep their behavior (read the old screens): welcome, public URL (warn when the address in the browser is not `ORIGIN`), Pocket ID server (test, then save), login client (copy the callback URL, client ID, client secret), sign in (the owner signs in with Pocket ID), Claude connector (copy the MCP URL, make or remove the static token, show a new token one time), done.
- A value that an env var sets shows as read-only text with a `Badge` "Set by env var". A secret never goes back to the browser: show "Saved" and an empty field.
- Copy fields: an `InputGroup` with a read-only input and a copy button. The button shows a check for a moment and a toast.
- The locked page (`data.locked`): a `Card` that says where the setup link is (the server log) and what it looks like. No form.
- After setup is complete, `/setup` with no `step` redirects to `/settings`. `/setup?step=<id>` still opens that step, so the owner can change one setting.

## Settings screen

`/settings` in the app shell, `Page` with `width="narrow"`, a `PageHeader`, then `Card`s:

- Appearance: light, dark or system as a `ToggleGroup` (`setMode`, `resetMode`, `userPrefersMode` from `mode-watcher`).
- Login: the public URL, the Pocket ID server, the client ID, the owner. Each row shows the value, where it comes from (env var or saved), and a "Change" link to its wizard step.
- Claude connector: the MCP URL with a copy button, the state of the static token, and the make and remove actions. Remove asks first with an `AlertDialog`. A new token shows one time with a copy button.
- Account: the name of the owner and a "Sign out" button (a form that posts to `/auth/logout`).

The `load` returns the `PageMeta` and what `settingsView(env)` gives. With `DEV_AUTH_BYPASS=1`, say so in an `Alert`.

## Login

Now `/auth/login` is a `+server.ts` that sends the visitor straight to Pocket ID, and `/auth/callback` writes its own HTML on an error. Replace both with pages:

- `/auth/login`: replace `+server.ts` with `+page.server.ts` and `+page.svelte`. The `load` reads `returnTo`. The page is `CenteredPage` with one `Card`: "Sign in to fitcheck", one line of text, and one button "Sign in with Pocket ID". Start from `src/lib/components/auth/login-form.svelte` and remove what fitcheck does not have: the Apple and Google buttons, the email and password fields, the sign-up and terms lines. No background image. The button posts a form action that calls `beginLogin(event, returnTo)` and redirects with `{ external: true }`. When `beginLogin` throws, return `fail` and show the message in an `Alert`.
- `/auth/callback`: replace `+server.ts` with `+page.server.ts` and `+page.svelte`. The `load` calls `completeLogin(event)` and redirects to `returnTo`. On an error it returns the message with status 400 (`error(400, ...)` or a returned value). The page shows a `Card` "Sign-in failed", the message, and a "Try again" button to `/auth/login`.
- `/auth/logout` stays a POST endpoint. After it, the visitor lands on `/auth/login`.
- A signed-in visitor who opens `/auth/login` goes to `returnTo` or `/`. `/auth/*` is a public path, so `locals.user` is null there: call `getSessionUser(event)` in the `load`.
- `returnTo` must stay a path on this site. `beginLogin` checks it. Do not put it into a link by hand.

Check the whole flow against `src/hooks.server.ts`: it redirects a visitor with no session to `/auth/login?returnTo=...`, and it answers a POST with no session with 401.

## Acceptance

1. Tests for the logic that you move or write (`src/lib/setup/**`): step order, what each action saves, env var wins, a secret never returns.
2. `src/lib/server/setup.test.ts` and `src/lib/server/auth.test.ts` still pass, unchanged.
3. The four npm commands pass.
4. Screenshots at 390 x 844 and 1280 x 800, light and dark: the locked page, each of the seven steps, a step with an error, the settings screen, the login page, the login error page. You looked at each one. For the wizard, run the server with no `DEV_AUTH_BYPASS` and an empty database, and open the setup link from the server log.
5. With `DEV_AUTH_BYPASS=1`, `/settings` loads and `/setup?step=issuer` opens that step.
