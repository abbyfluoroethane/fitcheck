# Package C: quick add

Suggested model: sonnet.

## Goal

The quick add screen at `/add`. A user stands at the closet with a phone and adds many items in a row. Each item takes a photo and a few taps.

## Files you own

```text
src/routes/(app)/add/**
src/lib/item-form/quick-add.ts
src/lib/item-form/quick-add.test.ts
src/lib/components/add/**
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md
src/lib/shared/types.ts  src/lib/shared/sections.ts
src/lib/item-form/form.ts (read-only, shared with package B)
src/lib/item-form/quick-add.ts  src/lib/item-form/quick-add.test.ts
src/lib/shell/nav.ts (addUrl, itemUrl)
src/lib/components/shared/** (Page, PageHeader, CategoryIcon)
src/lib/components/ui/{field,input,native-select,toggle-group,radio-group,button,spinner,sonner,alert,popover,command}/
git show afd24ec:src/lib/components/item/QuickAddForm.svelte
```

## What to build

One form, phone first, `Page` with `width="narrow"`. The order of the fields is fixed:

1. Photo. A large 3:4 tap area with a camera icon. It is a file input with `accept="image/*"` and `capture="environment"`, so a phone opens the camera. After a pick, the area shows a preview of the photo, with "Retake" and "Remove". A second, quiet control picks from the library (the same input with no `capture`). The photo is optional.
2. Category. Six choices, all in view: a `ToggleGroup` (`type="single"`) in a grid of 2 or 3 columns, each with its `CategoryIcon` and label. A hidden input posts the value.
3. Section. The sections of the chosen category (`sectionsForCategory`) as choices that wrap, plus "Other" with a text field. The list changes when the category changes. The form posts `section`, or `section=__other` and `sectionOther` (`readSection` in `form.ts`).
4. Name. One `Input`. `enterkeyhint="done"`.
5. Color. One `Input` with the colors in use as hints (a `datalist` is fine). Optional.

Two submit buttons at the end, both `size="lg"` and full width on a phone:

- "Save and add next" is the `default` button. After a good save it shows `toast.success('Saved <name>')` with an "Open" action that goes to the item, clears the photo, the name and the color, keeps the category and the section, and puts the focus where the next item starts.
- "Save" goes to the item screen (`itemUrl(id)`).

Use two named actions or one action with the value of the submit button. Keep the logic in `quick-add.ts`: `quickAdd` makes the item and saves the photo. When the photo is refused, the item stays and the user goes to `/items/<id>?photoError=1`.

- `/add?category=&section=` sets the first choices (`quickAddDefaults`). The closet links here with them.
- On a `fail(400)`, show each issue in its `Field.Error`, keep what the user typed. The browser drops the chosen file after a failed post with no JavaScript. With `use:enhance` keep the file in the input.
- While the form saves, both buttons are off and the pressed one shows a `Spinner`. Photos are large, so this takes a moment.
- The `load` adds `colors` from `items.listColors()` for the hints.
- The header of the shell hides its own Add button on this screen. The sidebar counts update after each save (a form action reloads them).

## Acceptance

1. `quick-add.test.ts` covers: an item with a photo, an item with no photo, a bad input, a refused photo, both ways to end (next and open), the defaults from the URL.
2. The four npm commands pass.
3. Screenshots at 390 x 844 and 1280 x 800, light and dark: the empty form, a category and a section chosen, a photo chosen, an error on the name, the toast after a save. You looked at each one.
4. At 390 x 844, the photo area, the category and the start of the section list fit on the first screen.
5. Saving three items in a row needs no scroll back to the top and no change of the category.
