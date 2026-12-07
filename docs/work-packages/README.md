# Work packages

Six builders work at the same time, each in its own git worktree made from the same commit. Each builder does one work package.

| Package | File                                             | Goal                                            | Suggested model |
| ------- | ------------------------------------------------ | ----------------------------------------------- | --------------- |
| A       | [A-items-service.md](A-items-service.md)         | Item service on SQLite                          | sonnet          |
| B       | [B-photos.md](B-photos.md)                       | Photo files, copies, contact sheet, photo route | opus            |
| C       | [C-mcp.md](C-mcp.md)                             | MCP tools and MCP auth                          | opus            |
| D       | [D-shell-auth-grid.md](D-shell-auth-grid.md)     | Web login, app shell, grid screen               | sonnet          |
| E       | [E-add-and-item.md](E-add-and-item.md)           | Quick add screen, item screen                   | sonnet          |
| F       | [F-import-pwa-deploy.md](F-import-pwa-deploy.md) | Import script, PWA, Docker, README              | sonnet          |

## Rules for every builder

1. Read `ARCHITECTURE.md` and your work package file before you write code.
2. Change only the files that your package owns. Every other file is read-only for you.
3. Do not wait for another package. Code against the contracts. Test with `createTestDb()` or `createFakeServices()`.
4. Do not change a contract in silence. If you must, make the change and describe it first in your report.
5. Do not add a dependency. If you must, name it first in your report.
6. Do not run the shadcn-svelte CLI. Do not edit `src/lib/components/ui/`.
7. Make sure these four commands pass before you commit: `npm run check`, `npm run lint`, `npm run test`, `npm run build`.
8. Commit on your branch. Do not push.
9. Write docs, comments and commit messages in plain, short words and the active voice. No semicolons.

A stub of another package can make a screen show "not implemented" in your worktree. That is expected. Your tests must not depend on it.

## Files that no package owns

The architect owns these files. No builder changes them.

```text
package.json  package-lock.json  tsconfig.json  vite.config.ts  drizzle.config.ts
eslint.config.js  prettier.config.js  components.json  .gitignore  .npmrc  .prettierignore
.env.example  ARCHITECTURE.md  docs/work-packages/**
drizzle/**
src/app.html  src/app.d.ts  src/hooks.server.ts
src/lib/utils.ts  src/lib/components/ui/**
src/lib/shared/**
src/lib/server/env.ts  src/lib/server/env.test.ts  src/lib/server/errors.ts
src/lib/server/validate.ts  src/lib/server/services.ts
src/lib/server/db/**  src/lib/server/testing/**
src/routes/healthz/**
```

## Report

End your work with a short report:

- the commit hash
- what works, with the commands you ran
- every contract change, dependency change, or file you touched outside your package, and why
- what you did not verify
