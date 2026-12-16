# Package E: size systems

Suggested model: opus.

## Goal

Today `size` is free text, so one size has many spellings: `XXL`, `Men's XXL`, `22 Plus`, `13`, `Women's 13`. Replace it with a size system and a value from that system's list. The form offers only the systems that fit the category, and a value is a tap, not typing. Sizes sort in their real order (`XL` before `2XL`, `8` before `10`), and the filters and Claude use the same words.

This package changes shared files (`src/lib/shared/**`, `src/lib/server/**`, `drizzle/**`), so one builder does all of it. No other package runs at the same time.

## Files you own

```text
src/lib/shared/sizes.ts            (new)
src/lib/shared/sizes.test.ts       (new)
src/lib/shared/types.ts            (size fields of the item, input and filter schemas)
src/lib/server/db/schema.ts        (new columns)
drizzle/0006_size_systems.sql      (new, with the backfill)
drizzle/meta/**
src/lib/server/items.ts            (sort, filter, distinct sizes)
src/lib/server/mcp/**              (schemas, tools, mappers, list_sections)
src/lib/item-form/**               (reading the posted size)
src/lib/components/item/**         (edit form, detail fields, facts, variants)
src/lib/components/add/**          (quick add form)
src/lib/components/closet/**       (filters)
src/lib/components/shared/size-picker.svelte    (new)
src/lib/components/shared/variant-chips.svelte
src/lib/components/shared/item-card.svelte
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md
src/lib/shared/types.ts  src/lib/shared/units.ts (the pattern to copy: a list, labels, a default by category and section)
src/lib/shared/sections.ts  src/lib/shared/colors.ts
src/lib/server/db/schema.ts  drizzle/0005_multi_user_variants.sql
src/lib/server/items.ts  src/lib/server/mcp/{schemas,tools,mappers}.ts
src/lib/item-form/form.ts  src/lib/components/item/item-detail-fields.svelte
```

## The model

### Columns

Add three nullable columns to `item`. Keep `size`:

| Column        | Value                                                                                   |
| ------------- | --------------------------------------------------------------------------------------- |
| `size_system` | A key of `SIZE_SYSTEMS`. Null: no size                                                  |
| `size`        | The value, in the form that the system's list spells it. For `other`, the text as typed |
| `size_width`  | Shoes only: `narrow`, `wide` or `extra_wide`. Null means regular                        |

A bra keeps its band and cup in `size`, as `38DD`. The parse and the format live in `sizes.ts`, so no extra columns.

### Systems

All in `src/lib/shared/sizes.ts`, in this order. A list gives the order of the values, smallest first.

| Key                   | Long label             | Values                                                    | Short form | Long form             |
| --------------------- | ---------------------- | --------------------------------------------------------- | ---------- | --------------------- |
| `unisex`              | Unisex                 | XS, S, M, L, XL, 2XL, 3XL, 4XL                            | `2XL`      | `Unisex 2XL`          |
| `womens`              | Women's                | XS, S, M, L, XL, 2XL, 3XL, 4XL                            | `W XL`     | `Women's XL`          |
| `womens_numeric`      | Women's numerical      | 00, 0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24         | `W 22`     | `Women's 22`          |
| `womens_plus`         | Women's plus           | 1X, 2X, 3X, 4X, 5X                                        | `3X`       | `Women's plus 3X`     |
| `womens_plus_numeric` | Women's plus numerical | 14W, 16W, 18W, 20W, 22W, 24W, 26W, 28W, 30W, 32W          | `22W`      | `Women's plus 22W`    |
| `waist`               | Waist and inseam       | Waist 24 to 48. Inseam 26 to 36, optional                 | `32×30`    | `Waist 32, inseam 30` |
| `womens_shoe`         | Women's shoes (US)     | 5 to 15 in half sizes                                     | `W 13`     | `Women's 13`          |
| `mens_shoe`           | Men's shoes (US)       | 6 to 15 in half sizes                                     | `M 11.5`   | `Men's 11.5`          |
| `bra`                 | Bra (US)               | Band 28 to 50. Cup AA, A, B, C, D, DD, DDD, G, H, I, J, K | `38DD`     | `Bra 38DD`            |
| `one_size`            | One size               | (no value)                                                | `One size` | `One size`            |
| `other`               | Other                  | Free text, 40 characters                                  | as typed   | as typed              |

- Men's letter sizes are Unisex. There is no separate men's letter system.
- A shoe width adds to both forms when it is not regular: short `W 13 Wide`, long `Women's 13, wide`.
- `bra`: the band is a text field that takes only whole numbers 28 to 50, and the cup is a dropdown. The value is valid only with both.
- `other` is the way out for whatever does not fit a list, for example `3X-4X`. It is never an error.

### Systems for each category

`sizeSystemsFor(category, section)` gives the systems to offer, the default first. `other` is always last. The section can change the default, the way `defaultUnit` does:

| Category           | Systems, default first                                                  |
| ------------------ | ----------------------------------------------------------------------- |
| Tops               | unisex, womens, womens_numeric, womens_plus, womens_plus_numeric        |
| Outerwear          | unisex, womens, womens_numeric, womens_plus, womens_plus_numeric        |
| Dresses and skirts | womens_numeric, womens, womens_plus_numeric, womens_plus                |
| Bottoms            | womens_numeric, womens, womens_plus_numeric, womens_plus, unisex, waist |
| Shoes              | womens_shoe, mens_shoe                                                  |
| Underwear          | womens, unisex, womens_plus. Section matching `bra`: bra first          |
| Sleep and lounge   | unisex, womens, womens_plus                                             |
| Accessories        | one_size, unisex, womens                                                |

A stored system that the category does not offer still shows and saves. For example, an item moved from Tops to Accessories keeps `unisex XL`.

### Functions in `sizes.ts`

- `SIZE_SYSTEMS`, `SIZE_SYSTEM_LABELS`, `SIZE_WIDTHS`, `BRA_CUPS`
- `sizeValues(system)`: the list, for the pickers
- `sizeSystemsFor(category, section)`
- `normalizeSize(system, raw)`: the canonical value, or an error message that names the valid values. It accepts the usual spellings: `xxl` → `2XL`, `XXXL` → `3XL`, `13.0` → `13`, `38 dd` → `38DD`, `22w` → `22W`.
- `formatSize(item, 'short' | 'long')`: the display text, or `null` with no size
- `sizeRank(system, value)`: a number for the sort, from the list order. `other` sorts after the rest, then A to Z.
- `parseLegacySize(category, section, text)`: `{ system, size, width }` for the backfill and the markdown import. Anything that it cannot read becomes `{ system: 'other', size: text }`.

## Changes by layer

1. **Migration `0006_size_systems.sql`.** Add the columns. Then `backfillSizes` (`src/lib/server/db/index.ts`) reads each old size with `parseLegacySize` when the database opens, so the backfill and the services use one rule. It does nothing once every size has a system. A size that is null or blank stays null. Everything that it cannot match becomes `other` with the text unchanged. No size is lost.

   | Today                         | After                            |
   | ----------------------------- | -------------------------------- |
   | `XL`, `XXL` (tops, outerwear) | unisex `XL`, `2XL`               |
   | `Men's XXL`                   | unisex `2XL`                     |
   | `22 Plus`, `24 Plus`          | womens_plus_numeric `22W`, `24W` |
   | `13`, `Women's 13` (shoes)    | womens_shoe `13`                 |
   | `3X-4X`                       | other `3X-4X`                    |

2. **Item service.** Inside a variant group, variants sort by color, then size small to large (`compareSizes`). The filter takes a system and a size. `listFieldValues` drops `sizes`, because the pickers use the lists now. Each write goes through `resolveSize`.

3. **Form.** One `SizePicker` (`components/shared/size-picker.svelte`) serves the item edit form and quick add:
   - A `NativeSelect` for the system, filled from `sizeSystemsFor`. It starts on the system that this user picked last for this category (`localStorage`), else on the default.
   - The values: a `ToggleGroup` of chips for lists of 14 or fewer. A `NativeSelect` for longer lists (shoes).
   - Shoes: a width `ToggleGroup` (Narrow, Regular, Wide, Extra wide). Regular is the default.
   - Bra: an `Input` with `inputmode="numeric"`, `maxlength="2"` and a 28–50 check, beside a cup `NativeSelect`.
   - Other: an `Input`.
   - No size: a "No size" choice clears all three fields.
   - The form posts `sizeSystem`, `size` and `sizeWidth`. `form.ts` checks them with `normalizeSize`. Errors show in `Field.Error`.

4. **Display.**
   - Short form: item cards, variant chips, contact sheet labels, anywhere space is tight.
   - Long form: the item detail fields and facts, tables, and the MCP output (`size_label`).

5. **Closet filters.** A size filter: first the system, then one value from its list (a dropdown). Waist, bra and Other filter by system only. With no category chosen, offer every system. Active filters show as a `Badge` in short form.

6. **Claude (MCP).**
   - `create_item`, `update_item` and `add_variant` take `size_system`, `size` and `size_width`. They return a clear error that lists the valid values.
   - `search_items` takes `size_system` and `size`. A size alone, with no system, still matches the value in any system, so `size: "XL"` keeps working.
   - Every item in the output has `size_system`, `size`, `size_width` and `size_label` (long form).
   - `list_sections` adds the size systems of each category, with their values, so Claude can learn the exact words.
   - Update the tool descriptions. Keep them short.

7. **Markdown import.** No change: it writes through the item service, which reads a size with no system with `parseLegacySize`.

## Acceptance

1. `sizes.test.ts` covers: every system's list and order, `normalizeSize` with the usual spellings and the bad values, both forms of `formatSize` with and without a width, bra band limits (27 and 51 fail, 28 and 50 pass), `sizeRank` across systems, and `parseLegacySize` on every row of the backfill table plus blank and junk text.
2. A migration test runs `0006` on a database with the sizes from the backfill table and checks every row.
3. Tests for the item service: variants sort by size, the filter by system and values.
4. MCP tests: create and update with a system, a bad value gets a useful error, a search with only `size: "XL"`, and `list_sections` lists the systems.
5. The four npm commands pass.
6. Screenshots at 390 x 844 and 1280 x 800, light and dark: the picker for a top (chips), shoes (select and width), a bra (band and cup), Other, a band error, the closet size filter, and an item card and detail with a size. You looked at each one.
7. On a copy of the live database (`sqlite3 .backup`), the migration runs and every size that was set still shows, in its new form or as Other.
