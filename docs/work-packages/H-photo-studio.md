# Package H: photo studio (crop, color, shadow, sharper copies)

Suggested model: opus.

## Goal

Photos look bad, but the background removal is not the cause. Its edges are clean at full size. The causes are:

1. **No crop.** A cutout keeps the full phone frame (3000 x 4000) with the item floating in it. Shoes fill a third of their tile, tops most of theirs. The grid looks uneven.
2. **Warm, dim light.** Most photos are under warm indoor light. Black clothes look muddy brown, pink looks salmon, white hangers look beige.
3. **Flat white boxes.** The copies are flattened onto pure white. That is a box on the off-white page, a bright rectangle in dark mode, and there is no shadow.
4. **The wrong copy.** The grid loads a 300 x 400 thumb, which is soft on a phone. The full-screen viewer loads the original: the wall and bed behind the item, and a 5 MB file.
5. **Leftover bits.** Some cutouts keep stray pieces, such as a piece of bedding at the edge of the skirt.

Add a "studio" step that makes one clean image of each photo: cleaned, cropped, centred, color corrected, with a soft shadow, on a transparent background. Serve it at three sizes. Show it on a lilac-tinted tile in each theme. Rebuild every existing photo from its original, one time.

Decisions of the user:

- Hangers stay. The studio step does not try to remove them.
- A soft shadow, in the ink color.
- The tile is a faint lilac tint, in both themes.
- Color correction is always on. There is no toggle.

A prototype of the step on 10 live photos is the reference for the look: crop to the item, fill 86% of a 3:4 tile, gains from the background, a blur shadow 14 px down at 22% opacity (at 900 x 1200).

## Files you own

```text
src/lib/server/photos/studio.ts         (new)
src/lib/server/photos/studio.test.ts    (new)
src/lib/server/photos/image.ts
src/lib/server/photos.ts                (copies, rebuild)
src/lib/server/photos.test.ts
src/lib/server/photos/contact-sheet.ts  (cell background)
src/lib/server/db/schema.ts             (photo.studio_version)
src/lib/server/db/index.ts              (start the rebuild)
drizzle/0008_photo_studio.sql           (new)
drizzle/meta/**
src/lib/server/testing/fakes.ts
src/lib/shared/types.ts                 (PHOTO_VARIANTS, photoUrl, photoSrcset)
src/routes/photos/[id]/[variant]/+server.ts
src/app.css                             (--photo-tile)
src/lib/components/shared/item-photo.svelte
src/lib/components/item/item-photos.svelte
src/lib/components/overview/**          (photo tiles)
src/lib/components/closet/**            (only where a photo is drawn)
docs/ui.md                              (the photo rule)
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md
src/lib/server/photos.ts  src/lib/server/photos/{image,background,contact-sheet}.ts
src/routes/photos/[id]/[variant]/+server.ts
src/lib/components/shared/item-photo.svelte  src/lib/components/item/item-photos.svelte
```

## The studio step

`studio.ts` exports `makeStudio(original: Buffer, cutout: Buffer | null): Promise<Buffer>`. It returns a transparent PNG of 1600 x 2133 (3:4). It follows the EXIF orientation. It never changes the original or the cutout files.

### With a cutout

1. **Clean the mask.** Take the alpha channel. On a copy scaled to a longest side of 512, mark pixels with alpha 128 or more, and find the connected parts (8-neighbour flood fill). Keep the largest part, and every part that is at least 3% of its area. Drop the rest by setting their alpha to 0 at full size. This keeps a hanger that touches the garment and drops bits of bedding.
2. **Color and exposure.** Use the original's pixels where the cleaned alpha is under 8 as the reference. That is the wall, bed or floor, which is near neutral. On a copy scaled to 300 x 400:
   - `mean` is the average of the reference's R, G and B. Each channel gain is `mean / channel`, clamped to 0.85–1.15.
   - Exposure is `215 / mean`, clamped to 1.0–1.45. It never darkens.
   - Each channel gets `gain × exposure`, then saturation × 1.06.
   - With fewer than 5% reference pixels, skip this step.
3. **Crop.** Trim to the cleaned alpha's bounding box.
4. **Place.** Fit the item inside 86% of the 1600 x 2133 canvas, centred. Do not enlarge past 1:1 of the source.
5. **Shadow.** The item's alpha, × 0.22, blurred (sigma 32 at this size), in ink `#1e1e2e`, 25 px down. Under the item.

### Without a cutout

Background removal was off, failed, or was undone. There is no mask, so:

1. **Color and exposure** as above, with the outer 8% border of the image as the reference.
2. **Crop** to 3:4 from the centre (cover), and scale to 1600 x 2133 or smaller.
3. No shadow, no transparency.

### Copies

From the studio image, the photo service makes:

| File             | Size (longest side) | Format            | Use                         |
| ---------------- | ------------------- | ----------------- | --------------------------- |
| `<id>.sm.webp`   | 480                 | WebP, alpha, q 82 | grid, overview, small tiles |
| `<id>.md.webp`   | 960                 | WebP, alpha, q 82 | item screen carousel        |
| `<id>.lg.webp`   | 2133                | WebP, alpha, q 85 | full-screen viewer          |
| `<id>.thumb.jpg` | 400                 | JPEG on the tile  | contact sheet, fallback     |
| `<id>.mcp.jpg`   | 1024                | JPEG on the tile  | Claude                      |

The JPEGs are flattened onto the light tile color (`#f3f1f7`), not white. Paths of the WebP files follow the same pattern as the others, so no path columns are added. The original and the cutout stay as they are.

## Changes by layer

1. **Migration `0008_photo_studio.sql`.** Add `photo.studio_version integer not null default 0`. `STUDIO_VERSION = 1` lives in `studio.ts`. A change to the studio step bumps it, and every photo is rebuilt again.
2. **Photo service.**
   - `save`, `removeBackground` and `restoreBackground` call `makeStudio`, then write the five copies and set `studio_version`.
   - New `rebuildStale(limit)`: rebuilds photos with `studio_version < STUDIO_VERSION` from their original and cutout, one at a time, for every user. It does not call rembg. A photo that fails is logged and marked with the current version, so one bad file cannot loop.
   - On start (`db/index.ts` or the service setup), run `rebuildStale` in the background in batches of 10, with a short pause between batches. The VM has 3 GB and rembg uses about 1.4 GB, so never two at once.
   - Until a photo is rebuilt, the route serves its old thumb and mcp for `sm`, `md` and `lg`.
3. **Photo route.** Add `sm`, `md` and `lg` to `PHOTO_VARIANTS`. `lg` replaces `original` in the UI. `original` stays, for "Show original".
4. **Tile color.** `--photo-tile` in `app.css`: light `oklch(0.965 0.012 305)` (about `#f3f1f7`), dark `oklch(0.27 0.02 290)` (about `#24222f`). Every photo is drawn on it.
5. **UI.**
   - `ItemPhoto`: `<img src=sm srcset="sm 480w, md 960w" sizes=...>` with `object-contain` on `bg-[--photo-tile]`. The image is already 3:4, so there is no crop and no box.
   - Overview tiles and the attention rows use `ItemPhoto` or the same `srcset`.
   - Item carousel: `md`, with `lg` in the `srcset`.
   - Full-screen viewer: `lg` on the tile color, and a "Show original" button that switches to `original` and back.
   - Cache: the URL carries `?v=<studio_version>`, so a rebuilt photo replaces the old one in the browser.
6. **Contact sheet.** Cell background is the light tile color, so it matches.
7. **Docs.** `docs/ui.md`: a photo is always drawn on `--photo-tile` with `object-contain`, from `ItemPhoto`.

## Acceptance

1. `studio.test.ts`, with images made by sharp:
   - the mask keeps the largest part and a 5% part, drops a 1% part;
   - the gains are clamped at each end, exposure never darkens, a warm background gives a blue gain over 1;
   - fewer than 5% reference pixels skips the correction;
   - the crop and placement: the item fills 86% of the limiting side, centred, and the canvas is 3:4;
   - without a cutout, the output is 3:4 and has no alpha.
2. Photo service tests: save writes the five copies and sets the version; remove and restore background rebuild them; `rebuildStale` rebuilds only stale photos, skips nothing twice, and survives a broken file.
3. A migration test: `0008` on a copy of a database with photos sets `studio_version` to 0.
4. The four npm commands pass.
5. On the live photos (copy them with `tar` over ssh, as in the prototype): run the studio step on every photo and look at a before and after grid, in light and dark. Fix what looks wrong.
6. Screenshots at 390 x 844 and 1280 x 800, light and dark: the closet, the overview, the item screen, the viewer and "Show original". You looked at each one.
7. After the deploy, the rebuild finishes on the server, memory stays under the limit, and every photo has `studio_version = 1`.

## As built

What changed from the plan above:

- A small item is enlarged to fill its tile, so the old 768 x 1024 photos match the rest. The plan said not to enlarge.
- The shadow and fill are as planned. The canvas is 1600 x 2133. The `lg` copy is the full canvas.
- The browser cache stays as it was: `private, no-cache` with an ETag. A rebuilt photo has a new ETag, so the browser loads it on its next request. No `?v=` on the address is needed for the rebuild.
- The rebuild runs in batches of 5 with a 2 s pause. It starts the first time `getServices` is called (`services.ts`), so tests never start it.
- In the viewer, "Show original" switches to the uploaded photo. It goes back to the cleaned photo each time the viewer opens.
- Studio version 2 (beta.12) changes the mask clean-up. rembg kept a door frame joined to a shirt through the hanger hook, and a haze of bedding (alpha 128–250) fused to a skirt. Now the item is the solid pixels (alpha 245 and up), without thin solid lines that reach the edge of the photo. Holes inside it are filled. Soft parts (alpha 128–244) that touch it stay only when they are small (5% of the item at most): a hanger stays, a haze goes. The soft edge kept around the item is 3 px of the 512 px mask.
- A better rembg model (BiRefNet) would avoid most of this, but it needs more than the 2.2 GB that is free on the server. The kernel killed it twice.
