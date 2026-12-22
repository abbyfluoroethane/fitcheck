# Work packages: the shadcn-svelte rebuild

Four builders work at the same time, each in its own git worktree made from the same commit. Each builder does one work package. The foundation is done: the theme, the components, the app shell and the shared components. Each screen is a stub.

| Package | File                                                   | Goal                                          | Suggested model |
| ------- | ------------------------------------------------------ | --------------------------------------------- | --------------- |
| A       | [A-overview-closet.md](A-overview-closet.md)           | Overview screen. Closet grid, filters, search | opus            |
| B       | [B-item.md](B-item.md)                                 | Item screen and photo management              | opus            |
| C       | [C-quick-add.md](C-quick-add.md)                       | Quick add screen                              | sonnet          |
| D       | [D-setup-settings-login.md](D-setup-settings-login.md) | Setup wizard, settings screen, login pages    | opus            |
| E       | [E-sizes.md](E-sizes.md)                               | Size systems: lists, picker, filter, MCP      | opus            |
| F       | [F-styles.md](F-styles.md)                             | Style fields: fit, cut, length, heel and more | opus            |
| G       | [G-locations.md](G-locations.md)                       | Locations, current location, wear state, bulk | opus            |
| H       | [H-photo-studio.md](H-photo-studio.md)                 | Photo studio: crop, color, shadow, sizes      | opus            |

## Rules for every builder

1. Read `ARCHITECTURE.md`, `docs/ui.md` and your work package file before you write code.
2. Change only the files that your package owns. Every other file is read-only for you.
3. Do not wait for another package. A stub of another package is expected in your worktree.
4. Build each screen from `src/lib/components/ui/` and `src/lib/components/shared/`. Follow `docs/ui.md`: which component for which job, spacing, empty states, forms, toasts.
5. Do not run the shadcn-svelte CLI. Do not fetch a component. Do not edit `src/lib/components/ui/` or `src/lib/hooks/`. If you need one more component, say so in your report.
6. Do not change a shared component or a contract in silence. If you must, make the change and describe it first in your report.
7. Do not add a dependency. If you must, name it first in your report.
8. Do not write a color value, a new font or a custom navigation. No `fk-` classes.
9. Every screen under `(app)` returns a `PageMeta` from its `load` (see `docs/ui.md`). A screen does not write its own `<title>`.
10. Keep logic out of `.svelte` files where you can. Put it in a `.ts` file with tests. Keep the tests of the logic that you keep. Replace the tests of the logic that you replace.
11. Make sure these four commands pass before you commit: `npm run check`, `npm run lint`, `npm run test`, `npm run build`.
12. Take screenshots of each of your screens at 390 x 844 and 1280 x 800, in light and in dark (`docs/ui.md` says how). Look at each one. Fix what looks wrong: overflow, clipped text, bad contrast, a layout that wastes a phone screen.
13. Commit on your branch. Do not push.
14. Write docs, comments, commit messages and UI text in plain, short words and the active voice. No semicolons. One name for one thing.

The old UI is in git history. Read an old file with `git show afd24ec:<path>`, for example `git show afd24ec:src/lib/components/item/QuickAddForm.svelte`. Use it for the behavior, not for the look.

## Files that no package owns

The architect owns these files. No builder changes them.

```text
package.json  package-lock.json  tsconfig.json  vite.config.ts  drizzle.config.ts
eslint.config.js  prettier.config.js  components.json  .gitignore  .npmrc  .prettierignore
.env.example  ARCHITECTURE.md  docs/ui.md  docs/registry/**  docs/work-packages/**
drizzle/**  static/**
src/app.css  src/app.html  src/app.d.ts  src/hooks.server.ts  src/service-worker.ts
src/lib/utils.ts  src/lib/hooks/**  src/lib/components/ui/**
src/lib/components/shell/**  src/lib/components/shared/**
src/lib/shell/**  src/lib/shared/**
src/lib/item-form/form.ts  src/lib/item-form/form.test.ts
src/lib/server/**
src/routes/+layout.svelte  src/routes/+layout.server.ts  src/routes/+error.svelte
src/routes/(app)/+layout.svelte  src/routes/(app)/+layout.server.ts  src/routes/(app)/+error.svelte
src/routes/healthz/**  src/routes/mcp/**  src/routes/photos/**  src/routes/.well-known/**
scripts/**
```

`src/lib/item-form/form.ts` is shared by packages B and C. Both read it. If one of them must change it, the change adds to it and does not change what is there, and the report names it.

## Test data

Start a dev server with an empty database and no login:

```sh
DEV_AUTH_BYPASS=1 ORIGIN=http://localhost:<port> DATABASE_PATH=/tmp/<name>/fitcheck.db \
  PHOTOS_DIR=/tmp/<name>/photos npx vite dev --port <port> --strictPort
```

The quick add screen is a stub in your worktree, so it cannot add items. Make test items with a short `tsx` script that calls `getServices()` (`#lib/server/services.ts`) with the same `DATABASE_PATH` and `PHOTOS_DIR`: `items.create(...)`, then `photos.save(item.id, buffer)` with a JPEG from `sharp`. Include items with no photo, each status, a long name, an archived item and at least 30 items in one category. Do not commit the script.

## Report

End your work with a short report:

- the commit hash
- what works, with the commands you ran
- the paths of your screenshots, and what you fixed after you looked at them
- every change to a shared component or a contract, every dependency change, every file you touched outside your package, and why
- every component that you needed and did not have
- what you did not verify
