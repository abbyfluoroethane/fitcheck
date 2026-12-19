# Package F: style fields (fit, cut, length and the rest)

Suggested model: opus.

## Goal

Today `fit` is one free-text field. Only 12 of 69 items have it, and it holds fit, rise, cut, inseam, length, heel heights and notes all mixed together: `High rise, straight leg`, `1.3 in platform, 2.7 in block heel`, `Above the knee`. Replace it with style fields. Each field has a fixed list, and the form shows only the fields that fit the category and section. A value is a tap, not typing. The closet filters and Claude use the same words. The free text stays as fit notes, for what the lists do not cover.

Package E (size systems) is the pattern. Copy its shape: one `.ts` file of lists and rules with tests, a generic picker, a migration with a backfill in TypeScript, and the same changes in each layer.

This package changes shared files (`src/lib/shared/**`, `src/lib/server/**`, `drizzle/**`), so one builder does all of it. No other package runs at the same time.

## Files you own

```text
src/lib/shared/styles.ts           (new)
src/lib/shared/styles.test.ts      (new)
src/lib/shared/types.ts            (style fields of the item, input and filter schemas, GROUP_FIELDS)
src/lib/server/db/schema.ts        (new columns, fit renamed)
src/lib/server/db/index.ts         (backfillStyles)
drizzle/0007_style_fields.sql      (new)
drizzle/meta/**
src/lib/server/validate.ts
src/lib/server/items.ts            (filter, text search, writes)
src/lib/server/testing/fakes.ts
src/lib/server/mcp/**              (schemas, tools, mappers, list_sections)
src/lib/server/import/**           (fit text goes through parseLegacyStyle)
src/lib/item-form/**               (reading the posted fields)
src/lib/components/item/**         (edit form, detail fields, facts)
src/lib/components/add/**          (quick add form)
src/lib/components/closet/**       (filters)
src/lib/components/shared/style-picker.svelte   (new)
src/lib/components/shared/item-card.svelte
src/lib/closet/**
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md  docs/work-packages/E-sizes.md
src/lib/shared/sizes.ts  src/lib/shared/sections.ts  src/lib/shared/types.ts
src/lib/components/shared/size-picker.svelte  src/lib/item-form/size-picker.ts
src/lib/server/db/schema.ts  src/lib/server/db/index.ts (backfillSizes)  drizzle/0006_size_systems.sql
src/lib/server/items.ts  src/lib/server/mcp/{schemas,tools,mappers}.ts
```

## The model

### Columns

Rename `fit` to `fit_notes` and keep its text. Add these nullable columns to `item`:

| Column            | Kind                   | Shared by a variant group | Value                                                      |
| ----------------- | ---------------------- | ------------------------- | ---------------------------------------------------------- |
| `fit`             | list                   | no, each variant          | How it fits you. The same shirt is tight in M, loose in XL |
| `fit_notes`       | text, 200              | no, each variant          | The old `fit` text. Free notes                             |
| `cut`             | list                   | yes                       | Leg cut of pants                                           |
| `rise`            | list                   | yes                       | Bottoms                                                    |
| `length`          | list, one per category | yes                       | One column. The list depends on the category and section   |
| `inseam`          | number, inches         | yes                       | Shorts only                                                |
| `silhouette`      | list, one per category | yes                       | Dresses, skirts and tops                                   |
| `neckline`        | list                   | yes                       |                                                            |
| `sleeve`          | list                   | yes                       | Sleeve length                                              |
| `heel`            | list                   | yes                       | Heel height class                                          |
| `heel_shape`      | list                   | yes                       |                                                            |
| `heel_height`     | number, inches         | yes                       |                                                            |
| `platform_height` | number, inches         | yes                       |                                                            |

A list column holds a key, such as `wide_leg`. The labels live in `styles.ts`. Add every "yes" column to `GROUP_FIELDS`, so a change on one variant changes the whole group, and a new variant copies them.

### Lists

All in `src/lib/shared/styles.ts`. A list is in display order. For `length` and `sleeve` and `heel` that is shortest or lowest first.

| Field                   | Values                                                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| fit                     | Tight, Regular, Loose, Oversized                                                                                                                                |
| cut                     | Skinny, Slim, Straight, Tapered, Bootcut, Flare, Wide leg, Barrel, Mom, Boyfriend, Baggy, Jogger                                                                |
| rise                    | Low, Mid, High, Ultra high                                                                                                                                      |
| length: dresses, skirts | Micro, Mini, Above knee, Knee, Midi, Maxi, Floor                                                                                                                |
| length: tops            | Cropped, Regular, Longline, Tunic                                                                                                                               |
| length: outerwear       | Cropped, Hip, Thigh, Knee, Midi, Maxi                                                                                                                           |
| length: pants           | Capri, Cropped, Ankle, Full                                                                                                                                     |
| length: shorts          | Micro, Short, Mid-thigh, Bermuda                                                                                                                                |
| silhouette: dresses     | A-line, Flare, Fit and flare, Bodycon, Sheath, Shift, Wrap, Slip, Babydoll, Empire, Mermaid, Tiered, Bubble                                                     |
| silhouette: skirts      | A-line, Flare, Pencil, Bodycon, Wrap, Slip, Pleated, Tiered, Mermaid, Bubble                                                                                    |
| silhouette: tops        | Babydoll, Peplum, Boxy, Wrap, Corset                                                                                                                            |
| neckline                | Crew, Scoop, V-neck, Square, Sweetheart, Boat, Off-shoulder, One shoulder, Halter, Cowl, Keyhole, High neck, Mock neck, Turtleneck, Collared, Henley, Strapless |
| sleeve                  | Sleeveless, Spaghetti strap, Cap, Short, Elbow, Three-quarter, Long                                                                                             |
| heel                    | Flat, Low, Mid, High                                                                                                                                            |
| heel_shape              | Block, Stiletto, Kitten, Wedge, Cone                                                                                                                            |
| inseam                  | 1 to 12, in steps of 0.5                                                                                                                                        |
| heel_height             | 0 to 8, in steps of 0.1                                                                                                                                         |
| platform_height         | 0 to 4, in steps of 0.1                                                                                                                                         |

- Babydoll is a silhouette, not a length: it is a cut that flares from under the bust. So it is in the dress list and the top list.
- Sleeve is the length only. A sleeve style (puff, bell, raglan) goes in fit notes.
- Heel class from the height: under 1 in is Flat, 1 to 2 is Low, over 2 to 3.5 is Mid, over 3.5 is High. The form fills the class when the height changes and the class is empty or was filled this way. The user can change it.
- Every list field has no "Other". Fit notes is the way out.

### Fields for each category

`styleFieldsFor(category, section)` gives the fields to show, in this order. A section match ignores case and looks for the word, the way `sizeSystemsFor` finds `bra`.

| Category                    | Fields                                                         |
| --------------------------- | -------------------------------------------------------------- |
| Tops                        | fit, length (tops), silhouette (tops), neckline, sleeve        |
| Bottoms                     | fit, cut, rise, length (pants)                                 |
| Bottoms, section `shorts`   | fit, rise, length (shorts) or inseam                           |
| Bottoms, section `leggings` | fit, rise, length (pants)                                      |
| Dresses and skirts          | fit, silhouette (both lists, merged), length, neckline, sleeve |
| …section `skirt`            | fit, silhouette (skirts), length, rise                         |
| …section `dress`            | fit, silhouette (dresses), length, neckline, sleeve            |
| Outerwear                   | fit, length (outerwear), sleeve                                |
| Shoes                       | heel, heel_shape, heel_height, platform_height                 |
| Underwear                   | fit                                                            |
| Sleep and lounge            | fit, length (tops), neckline, sleeve                           |
| Accessories                 | none                                                           |

Fit notes shows for every category.

A stored value that the category no longer offers still shows and saves, the same rule as sizes. An item moved from Dresses to Tops keeps `length: midi`.

**Shorts: inches or a scale.** A small switch, "Inches | Length", picks which input shows. The form remembers the last choice in `localStorage`. Each is its own column, so both can be set (Claude can do that). The display shows each that is set.

### Functions in `styles.ts`

- `STYLE_FIELDS`: the key, label, kind (`list` or `number`), group or variant, and the number range, for each field
- `styleValues(field, category, section)`: the list to offer
- `styleFieldsFor(category, section)`
- `styleLabel(field, value)`: `wide_leg` → `Wide leg`. A number gets `in`: `5` → `5 in`
- `normalizeStyle(field, raw)`: the key, or an error message that names the valid values. It takes a key, a label, or a near spelling: `Wide Leg`, `wide-leg`, `3/4` → `three_quarter`, `vneck` → `v_neck`. A number takes `5`, `5.0`, `5 in`, `5"`.
- `heelClass(height)`: the class from the height
- `styleSummary(item)`: the short line for a card, at most two parts, picked by category. Bottoms: rise, cut (`High rise · Straight`). Dresses and skirts: silhouette, length (`A-line · Midi`). Tops: fit when not regular, then silhouette or length (`Oversized · Cropped`). Shoes: heel height and shape (`2.7 in block`). Else fit when not regular. `null` when none is set.
- `styleRows(item)`: label and long value for each set field, in `styleFieldsFor` order, then the stored fields that the category does not offer. For the detail and MCP.
- `parseLegacyStyle(category, section, text)`: the fields that the text names, plus what is left over as notes. Used by the backfill and the markdown import.

## Changes by layer

1. **Migration `0007_style_fields.sql`.** Rename the column and add the new ones. Then `backfillStyles` (`src/lib/server/db/index.ts`) runs `parseLegacyStyle` on each row with `fit_notes` when the database opens. It runs one time: it writes the setting `styles_backfilled` when it is done, and checks it first. The parse takes out only what it is sure of. What is left stays in `fit_notes`, with commas and spaces cleaned. When nothing is left, `fit_notes` becomes null.

   | Today                                            | After                                                            |
   | ------------------------------------------------ | ---------------------------------------------------------------- |
   | `Regular fit` (×4)                               | fit regular                                                      |
   | `A bit loose`                                    | fit loose                                                        |
   | `High rise, straight leg` (jeans)                | rise high, cut straight                                          |
   | `Mid rise, 5 in inseam` (shorts)                 | rise mid, inseam 5                                               |
   | `Above the knee` (skirt)                         | length above_knee                                                |
   | `2 in heel` (heels)                              | heel_height 2, heel low                                          |
   | `1.3 in platform, 2.7 in block heel`             | platform_height 1.3, heel_height 2.7, heel_shape block, heel mid |
   | `Lapel collar, flap pockets, two-button closure` | fit_notes unchanged                                              |
   | `Shapeless on her`                               | fit_notes unchanged. No guess                                    |

2. **Item service.** Each write runs `normalizeStyle` on each style field that the input sets. A value that is valid in no list of the field is an error. A value from another category's list is allowed (an item can move), but the form and Claude get only the current category's list. A number out of range is an error. The text search matches `fit_notes` in place of `fit`. The filter takes any list field: `{ cut: ['straight', 'wide_leg'], length: ['midi'] }`, each one a set.

3. **Form.** One `StylePicker` (`components/shared/style-picker.svelte`), below the size picker, in the item edit form, the quick add form ("More details") and nowhere else. Variants get no style picker, because the style fields are group fields, except fit. The add-variant dialog gets a fit picker only.
   - A list of 8 or fewer: a `ToggleGroup` of chips. Tap the chosen one again to clear it.
   - A longer list (neckline, cut, silhouette): a `NativeSelect` with an empty first choice.
   - A number: an `Input` with `inputmode="decimal"` and an `in` suffix, checked on blur.
   - Shorts: the "Inches | Length" switch.
   - Fit notes: a `Textarea`, where the old `fit` field was.
   - The form posts each field by its key. `form.ts` reads them. Errors show in `Field.Error`.

4. **Display.**
   - Item card: `styleSummary` under the size, in muted text. Nothing when it is null.
   - Item detail: one row for each set field (`styleRows`), then fit notes.

5. **Closet filters.** A style filter for each list field that the chosen category uses, as a multi-select dropdown. With no category chosen, only fit. Active filters show as a `Badge`: `Cut: Straight, Wide leg`. Put them in the URL the way the size filter does.

6. **Claude (MCP).**
   - `create_item` and `update_item` take every style field, by its column name in snake case. List fields take a key or a label. Numbers take inches. A bad value gets an error that lists the valid values for that item's category.
   - `fit` takes only the list now. Free text goes in `fit_notes`. A `fit` that is not in the list gets an error that says to use `fit_notes`.
   - `add_variant` takes `fit` and `fit_notes` only.
   - `search_items` takes each list field as one value or an array.
   - Every item in the output has its style fields by key, and `style` (the `styleRows` as `label: value` lines, long form).
   - `list_sections` adds the style fields of each category, with their values.
   - Update the tool descriptions. Keep them short.

7. **Markdown import.** The `fit` text of an imported item goes through `parseLegacyStyle`, the same as the backfill.

## Acceptance

1. `styles.test.ts` covers: each list and its order, `styleFieldsFor` for each category and the shorts, leggings, skirt and dress sections, `normalizeStyle` with keys, labels, near spellings and bad values, the number forms and ranges, `heelClass` at each edge (0.9, 1, 2, 2.1, 3.5, 3.6), `styleSummary` for each category, and `parseLegacyStyle` on every row of the backfill table plus blank and junk text.
2. A migration test runs `0007` on a database with the texts from the backfill table, checks every row, and checks that a second open changes nothing.
3. Tests for the item service: a group field change reaches every variant, fit stays per variant, the filter with two fields, the text search finds fit notes.
4. MCP tests: create and update with labels and keys, a bad value gets a useful error, free text in `fit` gets the `fit_notes` hint, a search by cut, and `list_sections` lists the fields.
5. The four npm commands pass.
6. Screenshots at 390 x 844 and 1280 x 800, light and dark: the picker for a top, jeans, shorts in both modes, a skirt, a dress, heels, a number error, the closet style filter, and an item card and detail with style fields. You looked at each one.
7. On a copy of the live database (`sqlite3 .backup`), the migration runs, every row of the backfill table comes out as the table says, and no fit text is lost.

## As built

What changed from the plan above:

- `fit` keeps its column name. The migration copies the old text to the new `fit_notes` column and clears `fit`, so no column is renamed.
- The shared style fields are in `SHARED_STYLE_FIELDS` (`styles.ts`), not in `GROUP_FIELDS`. `ItemGroup` keeps its short shape. The service syncs both lists.
- The one-time backfill runs while the setting `styles_backfill_pending` exists. The migration writes it and `backfillStyles` deletes it.
- The service fills the heel class from the heel height when no class is set or given, for Claude as well as the form.
- `search_items` returns only the shared style fields that are set on the group, and `fit` on a variant when set. The full item output has every field and a `style` text.
- Fit is the cut of the garment, not how it fits the wearer. Its first value was "Tight" until issue 4 renamed it to "Fitted", because "tight" read as "tight on me". Migration `0009_fit_fitted.sql` changes the stored values. `tight` stays an alias of `fitted`. `snug` is no alias: it is a fit status (issue 3).
