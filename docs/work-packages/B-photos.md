# B: photo service

Suggested model: opus.

## Goal

Implement `createPhotoService(db, photosDir)` in `src/lib/server/photos.ts`: store uploads, make the thumb and mcp copies with `sharp`, keep one primary photo per item, and make the contact sheet. Implement the route that serves photo files to the web UI.

## Files you own

```text
src/lib/server/photos.ts
src/lib/server/photos.test.ts
src/lib/server/photos/**                     (helper files, for example contact-sheet.ts, and their tests)
src/routes/photos/[id]/[variant]/+server.ts
```

## Files to read

```text
ARCHITECTURE.md
src/lib/shared/types.ts          Photo, PhotoVariant, photoUrl
src/lib/server/db/schema.ts      the photo table and its partial unique index
src/lib/server/errors.ts, validate.ts, env.ts, services.ts
src/lib/server/testing/db.ts     createTestDb()
src/lib/server/testing/fakes.ts  the fake photo service shows the primary photo rules
```

## Contract

The `PhotoService` interface, the constants and the file layout in `src/lib/server/photos.ts`. Keep the interface and its comments. Replace the stub.

Details:

- `save`
  - Check that the item exists (read the `item` table with drizzle). The item service is not a dependency of this service.
  - Read the image with `sharp(data, { failOn: 'error' })`. A buffer that sharp cannot read gives `ValidationError`.
  - Write the original bytes unchanged. Take the extension from the format that sharp reports (`jpeg` gives `.jpg`).
  - Thumb: `.rotate()` (EXIF orientation), fit inside `THUMB_SIZE` x `THUMB_SIZE`, no enlargement, JPEG quality about 80.
  - Mcp: the same with `MCP_SIZE`, JPEG quality about 85.
  - Put a white background under images with transparency before the JPEG step.
  - Write the files first, then the row. If the row insert fails, delete the files.
  - Change the primary photo in one transaction. The partial unique index rejects two primary photos: clear the old one before you set the new one.
- `remove` deletes the row first, then the files. A file that is missing already is not an error.
- `getFile` gives the absolute path, the content type and the size. Make sure that the path stays inside `photosDir`.
- `readMcpJpeg` gives null when the item has no photo or the file is not on disk.
- `contactSheet`
  - One JPEG. Choose the columns from the count: up to 4 items in one row, then 4 columns up to 12 items, then 5 columns.
  - Each cell: the mcp copy of the primary photo, cover-fit into a square of about 320 px, and a label strip under it.
  - The label is `<position>. <name>`. Draw it with an SVG overlay through `sharp.composite`. Escape `&`, `<`, `>` in the name. Cut a long name with an ellipsis so it stays inside the cell.
  - An item with no photo gets a plain cell with the label, and `hasPhoto: false`.
  - Keep the full sheet under about 1 MB (JPEG quality about 80) and no side over 2000 px.
  - `cells` maps each position to `itemId`, `name`, `row`, `column`.
  - Text needs a font on the server. Use a generic family (`sans-serif`) in the SVG. Name the font need in your report, because the Docker image must have one (package F installs `fonts-dejavu-core`).
- The route `GET /photos/[id]/[variant]`
  - 404 when the variant is not in `PHOTO_VARIANTS` or `getFile` gives null.
  - Stream the file (`fs.createReadStream` with `Readable.toWeb`), with `content-type`, `content-length` and `cache-control: private, max-age=31536000, immutable`. A photo file never changes after it is written.
  - The session check is in `hooks.server.ts`. Do not add one.

## Acceptance criteria

1. Tests in `src/lib/server/photos.test.ts` (and helper tests), with `createTestDb()` and a temp directory. Make test images with `sharp({ create: ... })`. At least:
   - `save` writes three files at the documented paths. The thumb is at most 400 px on its long side, the mcp copy at most 1024 px, both are JPEG.
   - A small image does not get larger.
   - An image with EXIF orientation 6 comes out rotated (width and height swap).
   - The first photo is primary. The second is not. `makePrimary: true` moves the primary flag.
   - `setPrimary` and `remove` keep exactly one primary photo. `remove` of the last photo leaves none.
   - `remove` deletes the three files.
   - `save` rejects an empty buffer, a text buffer, a buffer over `MAX_UPLOAD_BYTES`, and an unknown item, with the right error class.
   - `readMcpJpeg` gives a JPEG buffer (check the magic bytes `FF D8`), and null for an item with no photo.
   - `getFile` gives null for an unknown photo.
   - `contactSheet` for 1, 5, 13 and 20 entries gives the expected `columns`, `rows` and `cells`. The JPEG has the expected size in pixels.
   - `contactSheet` works when some entries have no photo, and when a name has `<&>` or 200 characters.
   - `contactSheet` rejects 0 and 21 entries.
2. Look at one contact sheet yourself (write it to a temp file and read it as an image). The labels must be readable.
3. No file outside "Files you own" changes.
4. `npm run check`, `npm run lint`, `npm run test` and `npm run build` pass.
