# E: quick add screen, item screen

Suggested model: sonnet.

## Goal

1. Quick add at `/add`: take a photo on a phone, pick category and section, type a name, save. Under 30 seconds per item.
2. The item screen at `/items/[id]`: edit all fields, add photos, set the primary photo, delete a photo, archive and unarchive.

## Files you own

```text
src/routes/add/**
src/routes/items/**
src/lib/components/item/**
src/lib/item-form/**             (form logic in .ts files, with tests)
```

## Files to read

```text
ARCHITECTURE.md
node_modules/fluorokit/README.md, node_modules/fluorokit/dist/base.css
src/lib/shared/types.ts, sections.ts
src/lib/server/items.ts, photos.ts, services.ts, errors.ts
src/lib/server/testing/fakes.ts
src/lib/components/ui/**
src/routes/+layout.svelte        package D owns the shell. Your pages render inside it
```

## Contract: shared form logic

In `src/lib/item-form/`, write plain functions that both screens use:

- `FormData` to `ItemCreate` or `ItemUpdate`. Tags come from one text field, split on commas.
- `ValidationError` issues to a map of field name to message.
- The list of sections for a category: the default sections, then other sections in use (from `items.listSections()`).

## Contract: quick add (`/add`)

- `load` gives `items.listSections()`. Query parameters `category` and `section` set the first choice.
- One form, `method="POST"`, `enctype="multipart/form-data"`, with `use:enhance`.
- Fields in this order:
  1. Photo: `<input type="file" name="photo" accept="image/*" capture="environment">`. Show a preview of the chosen photo.
  2. Category: six choices that fit a phone screen with no scroll (for example a grid of buttons that are radio inputs).
  3. Section: the sections of the chosen category, as buttons. Plus "other" with a text field for a new section.
  4. Name: text, required.
  5. More (closed at first): color, status. All other fields are on the item screen.
  6. Save.
- The action: parse the form, call `items.create`, then `photos.save(item.id, buffer)` when a photo is present.
- When `photos.save` throws `ValidationError`, keep the item, and go to `/items/<id>?photoError=1` so the user can add the photo again.
- After a good save, redirect to `/add?category=<category>&section=<section>&saved=<id>`. The page then shows "Saved <name>" with a link to the item, and an empty form with the same category and section. The user can add the next item at once.
- A `ValidationError` from `items.create` gives `fail(400, { issues, values })`. The form keeps the typed values. The browser does not keep the file: say so next to the photo field.
- Big touch targets (at least 44 px). The name field does not zoom the page on iOS (font size 16 px or more).
- Disable the save button while the upload runs, and show progress text.

## Contract: item screen (`/items/[id]`)

- `load` calls `items.get(id)`. Null gives `error(404, 'No item with this id')`. Also load `listSections()`, `listTags()`, `listColors()` for hints (`<datalist>`).
- Show the primary photo large (`photoUrl(item.primaryPhotoId, 'mcp')`), and the other photos as thumbs.
- Named form actions:
  - `save`: all fields of `itemUpdateSchema`. Call `items.update`.
  - `addPhoto`: one file, with a checkbox "make primary". Call `photos.save`.
  - `setPrimary`: `photoId`. Call `photos.setPrimary`.
  - `removePhoto`: `photoId`. Call `photos.remove`. Ask before the delete (an `alert-dialog`, or a second confirm step that works with no JavaScript).
  - `archive` and `unarchive`: call the service, then stay on the page. Show an "archived" banner on an archived item.
- Make sure that a `photoId` in an action belongs to the item of the page. Use `photos.list(id)`.
- Field controls: category and status as selects or radio groups, section as text with a datalist of the sections of the category, color and secondary color as text with a datalist, tags as one text field with commas, acquired on as `<input type="date">`, notes as a textarea.
- There is no delete of an item in v1.

## Acceptance criteria

1. Tests in `src/lib/item-form/`: `FormData` to input for create and update, empty optional fields become null, tags `" Goth, summer ,,goth"` become `['Goth', 'summer', 'goth']` (the service cleans them), issues to field map, section list for a category.
2. Tests of the actions with `createFakeServices()`. Export functions that take `(services, formData)` or `(services, id, formData)`, so the tests need no SvelteKit event. At least:
   - Quick add with a photo makes an item with a primary photo.
   - Quick add with no photo makes an item with no photo.
   - Quick add with an empty name returns issues and makes no item.
   - `save` changes fields. `archive` and `unarchive` work.
   - `setPrimary` and `removePhoto` with a photo of another item are refused.
3. Manual check with `DEV_AUTH_BYPASS=1 npm run dev` at a phone width. The real services are stubs in your worktree, so the save shows an error. Check the layout and the form behavior, and say in your report what you looked at.
4. No file outside "Files you own" changes.
5. `npm run check`, `npm run lint`, `npm run test` and `npm run build` pass.
