# fitcheck

A self-hosted wardrobe catalog for one person. A web UI adds clothes with a photo. An MCP endpoint lets Claude search the catalog and see the photos.

Status: scaffold. The services are stubs. See `docs/work-packages/`.

- [ARCHITECTURE.md](ARCHITECTURE.md): layout, conventions, commands
- [docs/mcp-auth.md](docs/mcp-auth.md): how Claude connects
- [docs/work-packages/](docs/work-packages/README.md): the build plan

## Quick start

```sh
npm install
cp .env.example .env
npm run dev
```
