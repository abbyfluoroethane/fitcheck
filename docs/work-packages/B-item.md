# Package B: item screen

Suggested model: opus.

## Goal

The item screen at `/items/<id>`: photo first, a status quick switch, the details, edit, photo management and archive.

## Files you own

```text
src/routes/(app)/items/**
src/lib/item-form/actions.ts
src/lib/item-form/actions.test.ts
src/lib/components/item/**
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md
src/lib/shared/types.ts  src/lib/shared/sections.ts  src/lib/shared/status.ts
src/lib/server/items.ts  src/lib/server/photos.ts (the interfaces)
src/lib/item-form/form.ts (read-only, shared with package C)
src/lib/item-form/actions.ts  src/lib/item-form/actions.test.ts
src/lib/components/shared/** (ItemPhoto, StatusToggle, StatusBadge, Page, PageHeader)
src/lib/components/ui/{field,input,textarea,native-select,toggle-group,alert-dialog,dialog,drawer,dropdown-menu,badge,alert,card,item,button,spinner,popover,command}/
git show afd24ec:src/lib/components/item/ItemEditForm.svelte
git show afd24ec:src/lib/components/item/ItemPhotos.svelte
```

## What to build

The server file has the actions `save`, `addPhoto`, `setPrimary`, `removePhoto`, `archive`, `unarchive`, and a `load` that returns the item, the sections, the tags, the colors and the `PageMeta`. Keep the action names or change them, but keep the logic in `src/lib/item-form/actions.ts` with tests.

Layout: one column on a phone. From `lg` up, two columns: the photos at the left (sticky), the facts and the forms at the right. Use `Page` with `width="full"` and set a max width yourself.

- Photos: the primary photo large in a 3:4 frame (`ItemPhoto` with `variant="mcp"`, `loading="eager"`). Under it a row of thumbs of all photos. A click on a thumb shows that photo large. A click on the large photo opens the original in a `Dialog`. With no photo, show the placeholder with an "Add photo" button.
- Photo management: "Add photo" is a file input with `accept="image/*"` (the camera or the library on a phone) that sends the `addPhoto` action as soon as the user picks a file. Show a `Spinner` while it uploads. Each photo has a menu (`DropdownMenu`): make primary, remove. Remove asks first with an `AlertDialog`. The action needs `confirmed=1`, as now.
- Status: `StatusToggle` right under the name. A change sends the `save` action with only `status`, shows a toast, and does not reload the form the user may be editing.
- Details: show the facts as a read view first (category, section, brand, color, second color, size, fit, date, tags as `Badge`s that link to `closetUrl({ tag })`, notes). An "Edit" button turns the view into the form in place. The form uses `Field` parts. Category is a `NativeSelect`. Section offers the sections of the category (`sectionsForCategory`) and takes a new one. Color offers the colors in use and takes a new one. Tags are one text field with commas, with the tags in use as hints.
- Save: `toast.success` on a good save, then back to the read view. On a `fail(400)`, stay in the form, show each issue in its `Field.Error`, and keep what the user typed.
- Archive: a quiet button at the end. Archive asks first with an `AlertDialog`. An archived item shows an `Alert` at the top with an "Unarchive" button.
- `?photoError=1` (quick add sends it when the photo was refused): show an `Alert` that says the item is saved and the photo is not.
- The breadcrumb comes from `load`: Closet, the category, the item name.

## Acceptance

1. `src/lib/item-form/actions.test.ts` covers every action: good input, bad input, an unknown item, a photo of another item, remove with no confirm.
2. The four npm commands pass.
3. Screenshots at 390 x 844 and 1280 x 800, light and dark: an item with three photos, an item with no photo, the edit form open, the edit form with an error, the remove dialog, an archived item. You looked at each one.
4. With the keyboard alone, a user can change the status, edit and save, and remove a photo.
5. A 404 for an unknown id shows the error screen of the app shell.
