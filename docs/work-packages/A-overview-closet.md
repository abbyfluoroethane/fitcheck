# Package A: overview and closet

Suggested model: opus.

## Goal

1. The overview screen at `/`: category counts, items that need attention, items added last.
2. The closet screen at `/closet`: search, filters, and a dense grid of photo cards.

## Files you own

```text
src/routes/(app)/+page.server.ts
src/routes/(app)/+page.svelte
src/routes/(app)/closet/**
src/lib/closet/**
src/lib/overview/**
src/lib/components/closet/**
src/lib/components/overview/**
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md
src/lib/shared/types.ts  src/lib/shared/sections.ts  src/lib/shared/status.ts
src/lib/server/items.ts (the ItemService interface)
src/lib/shell/nav.ts
src/lib/components/shared/** (ItemCard, ItemGrid, SectionHeading, PageHeader, Page)
src/lib/closet/filters.ts  src/lib/closet/load.ts  src/lib/closet/closet.test.ts
src/lib/components/ui/{card,item,empty,badge,input-group,drawer,popover,command,toggle-group,native-select,select,switch,skeleton,button}/
git show afd24ec:src/lib/components/grid/GridFilters.svelte   (old filter behavior)
```

## Overview screen

Write `src/lib/overview/load.ts` with `loadOverview(services)` and tests. The route file calls it and adds the `PageMeta`.

- Category counts: six cards or rows from `items.listSections()`. Each one shows the `CategoryIcon`, the label and the count, and links to `closetUrl({ category })`. A category with 0 items still shows.
- Needs attention, three groups: no photo, to donate (`status: 'donate'`), rarely worn (`status: 'rarely'`). Each group shows its count, up to 6 `ItemCard`s, and a link to all of them when there are more. The donate and rarely links are `closetUrl({ status })`. A group with no items does not show. When all three are empty, show one short line that says nothing needs attention.
- Recently added: the 12 newest items as `ItemCard`s.
- The service has no filter for "no photo" and no order by date. Read all items that are not archived in pages of 500 (`items.search({ limit: 500, offset })`) and work on the list in memory: no photo is `primaryPhotoId === null`, newest first is `createdAt` from high to low. The counts for donate and rarely can use `items.count({ status })`. Do not change `ItemService`. If the scan is too slow for you, say so in the report.
- With no items at all, the screen is one `Empty` with an "Add item" button.

## Closet screen

The URL holds the state: `/closet?category=&section=&color=&tag=&status=&q=&archived=1` (`src/lib/closet/filters.ts`). The sidebar links to `closetUrl({ category })`, so keep `closetUrl`, `parseClosetState` and `ClosetState` as they are. You may add fields.

- Search: an `InputGroup` with a search icon. It sets `q`. Update the URL with `goto` after a short pause in typing, with `keepFocus: true` and `replaceState: true`. Enter also works. A clear button shows when there is text.
- Filters: section (only when a category is set), color, status, tag, and "show archived". On a wide screen they sit in one row over the grid. On a phone one "Filters" button with the count of active filters opens a `Drawer` with the same controls. Active filters also show as `Badge`s that remove one filter on a click, and one "Clear" action removes all.
- Grid: `ItemGrid` with `ItemCard`. With no section filter and no search text, group the items by section with a `SectionHeading` per group. With all categories, also show the category. With a section filter or a search text, show one flat grid.
- The header (`PageHeader`) shows the category label or "Closet", the count of items shown, and an "Add item" button that links to `addUrl({ category, section })`.
- Empty states (`Empty`): no items in the catalog, no items in this category, no match for the search or the filters (with a "Clear filters" action).
- When `truncated` is true, say that the list shows the first 500 items.
- Changing a filter keeps the scroll position sensible: use `goto(url, { noScroll: true, keepFocus: true })`.

You may reshape `load.ts` and `filters.ts`. Keep or replace their tests.

## Acceptance

1. `loadOverview` has tests with `createFakeServices()`: counts, each attention group, the order and limit of recently added, more than 500 items, archived items left out.
2. The closet logic has tests: every URL parameter, round trip of `closetUrl` and `parseClosetState`, grouping, search.
3. The four npm commands pass.
4. Screenshots at 390 x 844 and 1280 x 800, light and dark: overview with data, overview with no items, closet with all categories, closet with one category and a filter, closet with a search and no match, the filter drawer open on a phone. You looked at each one.
5. At 390 px the grid has 3 columns and no sideways scroll. Long names and long section names truncate.
