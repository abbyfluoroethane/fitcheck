// Makes the PWA icons and the favicon. Run it one time and commit the files:
//
//   npx tsx scripts/make-icons.ts
//
// The icons are a flat tile (catppuccin mauve) with a clothes hanger mark (catppuccin base).

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const TILE = '#cba6f7';
const MARK = '#1e1e2e';

/** The hanger, drawn in a 512 x 512 box. `scale` sizes it around the center of the tile. */
function hanger(scale: number): string {
	return `<g transform="translate(256 256) scale(${scale}) translate(-256 -199)" fill="none" stroke="${MARK}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round">
<path d="M256 178 V160 C256 136 292 130 292 98 C292 72 272 58 252 58 C230 58 216 74 216 94"/>
<path d="M256 178 L92 292 C70 308 82 340 110 340 H402 C430 340 442 308 420 292 Z"/>
</g>`;
}

function svg(scale: number): string {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
<rect width="512" height="512" fill="${TILE}"/>
${hanger(scale)}
</svg>`;
}

const root = path.resolve(import.meta.dirname, '..');
const icons = path.join(root, 'static/icons');
fs.mkdirSync(icons, { recursive: true });

// A normal icon: the mark fills most of the tile.
await sharp(Buffer.from(svg(1.05)))
	.resize(512, 512)
	.png()
	.toFile(path.join(icons, 'icon-512.png'));
await sharp(Buffer.from(svg(1.05)))
	.resize(192, 192)
	.png()
	.toFile(path.join(icons, 'icon-192.png'));
// A maskable icon: the mark stays inside the safe zone (the inner 80 percent circle).
await sharp(Buffer.from(svg(0.78)))
	.resize(512, 512)
	.png()
	.toFile(path.join(icons, 'icon-maskable-512.png'));

fs.writeFileSync(
	path.join(root, 'src/lib/assets/favicon.svg'),
	svg(1.05).replace(' width="512" height="512"', '') + '\n'
);
console.log('Icons written to static/icons and src/lib/assets/favicon.svg');
