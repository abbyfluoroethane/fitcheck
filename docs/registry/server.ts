// Serves a local copy of the shadcn-svelte registry, for use with the shadcn-svelte CLI
// when the shell cannot reach shadcn-svelte.com.
//
//   static files:  <repo>/docs/static/registry/**   ->  /registry/**
//   init endpoint: /init?preset=<code>              ->  buildRegistryBase (docs/src/routes/init)
//
// Run: npx tsx docs/registry/server.ts <path to shadcn-svelte repo> [port]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

// The registry config imports .svelte icon files. The server does not need them.
registerHooks({
	load(url, context, nextLoad) {
		if (url.endsWith('.svelte')) {
			return { format: 'module', source: 'export default {};', shortCircuit: true };
		}
		return nextLoad(url, context);
	}
});

const repo = path.resolve(process.argv[2] ?? 'shadcn-svelte');
const port = Number(process.argv[3] ?? 4873);
const staticDir = path.join(repo, 'docs/static');

const { decodePreset } = await import('shadcn-svelte/preset');
const { buildRegistryBase } = await import(
	pathToFileURL(path.join(repo, 'docs/src/lib/registry/config.ts')).href
);

http
	.createServer((req, res) => {
		const url = new URL(req.url ?? '/', `http://localhost:${port}`);
		if (url.pathname === '/init') {
			const preset = decodePreset(url.searchParams.get('preset') ?? '');
			if (!preset) {
				res.writeHead(400).end('Expected ?preset= parameter to be a valid preset');
				return;
			}
			res.writeHead(200, { 'content-type': 'application/json' });
			res.end(JSON.stringify(buildRegistryBase(preset)));
			return;
		}
		const file = path.normalize(path.join(staticDir, decodeURIComponent(url.pathname)));
		if (!file.startsWith(staticDir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
			res.writeHead(404).end('Not found');
			return;
		}
		res.writeHead(200, {
			'content-type': file.endsWith('.json') ? 'application/json' : 'application/octet-stream'
		});
		fs.createReadStream(file).pipe(res);
	})
	.listen(port, '127.0.0.1', () => console.log(`registry on http://127.0.0.1:${port}/registry`));
