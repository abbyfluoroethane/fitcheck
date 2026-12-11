# fitcheck

A self-hosted wardrobe catalog for one person. A web UI adds clothes with a photo. An MCP endpoint lets Claude search the catalog and see the photos. Claude is the stylist. The app does not suggest outfits.

Screenshot: to do.

- [ARCHITECTURE.md](ARCHITECTURE.md): layout, conventions, commands
- [docs/deploy.md](docs/deploy.md): run it with Docker, back it up, restore it
- [docs/mcp-auth.md](docs/mcp-auth.md): how Claude connects

## Quick start

```sh
npm install
cp .env.example .env        # for local dev, set DEV_AUTH_BYPASS=1 in .env
npm run dev                 # http://localhost:5173
```

Without `DEV_AUTH_BYPASS`, the server prints a setup link when it starts:

```text
fitcheck setup: open http://localhost:5173/setup?token=...
```

Open it. The setup wizard asks for the Pocket ID server and the login client, signs you in, and makes you the first admin. It can also show how to connect Claude. After setup, the same page is Settings.

## Commands

```sh
npm run check               # types
npm run lint                # prettier and eslint
npm run test                # vitest, one run
npm run build               # output in build/
npm start                   # runs build/ with .env
npm run db:generate         # new migration after a schema change
npm run import:markdown -- <file> --category tops [--dry-run]
```

## Import from markdown

`npm run import:markdown` makes items from markdown that Outline exports. One file is one category. Each `## ` heading is a section. Each section has a table with the columns `Item`, `Color`, `Fit`, `Status` and `Notes`. Only `Item` is required. An empty `Status` becomes `ok`. Rows with an empty `Item` are skipped.

Run it with `--dry-run` first. A second run adds nothing, because the import skips an item that exists already (same category, section and name). The exit code is 1 when a row fails the validation, and 2 for a bad argument.

## License

MIT. See [LICENSE](LICENSE).
