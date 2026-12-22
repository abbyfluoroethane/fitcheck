# Package G: locations and wear state

Suggested model: opus.

## Goal

Today every item is in one closet. Many people keep clothes in more than one place: a closet and a dresser, an under-bed bin of off-season clothes, a second home, a partner's place. Add **locations**. Each user makes their own list, so a location can be a spot in one home, a whole other home or seasonal storage. Each variant is in one location. The user can say where they are now (the **current location**), and Claude then styles them from the clothes that are there.

Also add a **wear state** to each variant: clean, worn (can be worn again) or dirty. A dirty shirt is still in its location, so this is a field of its own, not a location. Claude does not suggest a dirty item.

Sorting a whole wardrobe into locations one item at a time is slow, so the closet grid gets a select mode with "Move to…" and "Mark as…" for many items at once.

This package changes shared files (`src/lib/shared/**`, `src/lib/server/**`, `drizzle/**`), so one builder does all of it. No other package runs at the same time.

## Files you own

```text
src/lib/shared/locations.ts            (new: Location, schemas, name rules)
src/lib/shared/locations.test.ts       (new)
src/lib/shared/wear.ts                 (new: wear states, labels)
src/lib/shared/types.ts                (locationId, wear, lastWornAt on Item, filters, schemas)
src/lib/shared/profile.ts              (currentLocationId)
src/lib/server/db/schema.ts            (location table, new item and profile columns)
src/lib/server/db/index.ts             (backfillLocations)
drizzle/0012_locations.sql             (new)
drizzle/meta/**
src/lib/server/locations.ts            (new: LocationService)
src/lib/server/locations.test.ts       (new)
src/lib/server/items.ts                (filters, writes, bulkUpdate, moveAll)
src/lib/server/profile.ts              (current location)
src/lib/server/services.ts             (adds locations)
src/lib/server/testing/**              (fakes, contract tests)
src/lib/server/mcp/**                  (schemas, tools, mappers)
src/lib/server/import/**               (optional location column)
src/lib/item-form/**
src/lib/closet/**                      (location and wear filters, select mode state)
src/lib/shell/nav.ts                   (locations in the sidebar)
src/lib/components/item/**
src/lib/components/add/**
src/lib/components/closet/**           (filters, select mode, action bar)
src/lib/components/shared/item-card.svelte   (wear badge, select checkbox)
src/lib/components/shared/location-picker.svelte   (new)
src/lib/components/shell/**            (location switcher)
src/lib/components/settings/locations-card.svelte  (new)
src/routes/(app)/**
ARCHITECTURE.md                        (data model, rules, closet URL)
```

## Read first

```text
ARCHITECTURE.md  docs/ui.md  docs/work-packages/F-styles.md
src/lib/server/db/schema.ts  src/lib/server/db/index.ts (backfillStyles)
src/lib/server/items.ts  src/lib/server/profile.ts (reinferFitStatus, the pattern for a call into items.ts)
src/lib/closet/filters.ts  src/lib/server/mcp/{schemas,tools,mappers}.ts
```

## The model

### Tables and columns

New table `location`:

| Column        | Kind     | Value                                                                     |
| ------------- | -------- | ------------------------------------------------------------------------- |
| `id`          | text     | ULID                                                                      |
| `owner_id`    | text     | The user. Not a foreign key, the same as `item.owner_id`                  |
| `name`        | text, 60 | Unique per owner among the locations that are not archived, ignoring case |
| `sort_order`  | integer  | Display order. The user can change it                                     |
| `is_default`  | integer  | 1 on exactly one location per owner: new items go there                   |
| `created_at`  | text     | ISO 8601 UTC                                                              |
| `archived_at` | text     | Null, or when it was archived. An archived location is empty              |

New columns on `item`. All three are **per variant**. They are not in `GROUP_FIELDS`. The black pair of jeans can be in the closet while the blue pair is in the bin.

| Column         | Kind                             | Value                                                 |
| -------------- | -------------------------------- | ----------------------------------------------------- |
| `location_id`  | text, not null, FK `location.id` | Where the variant is                                  |
| `wear`         | enum, not null, default `clean`  | `clean`, `worn`, `dirty`                              |
| `last_worn_at` | text, date                       | The day it was last marked worn or dirty. Null: never |

New column on `profile`: `current_location_id`, nullable. Null means "everywhere": no location is current.

### Rules

- A user always has at least one location that is not archived, and exactly one default. The service makes `Closet` when a user who has none needs one (the first create, the first list).
- A location can be renamed. The items follow, because they hold the id.
- To archive a location, its items must go somewhere first. `archive(id, moveTo)` moves every item, archived items included, to `moveTo` in the same transaction, then archives it. You cannot archive the default location. Make another one the default first. An archived location that is current stops being current.
- A location is never deleted, the same as an item.
- Wear: marking an item `worn` or `dirty` sets `last_worn_at` to today. Marking it `clean` keeps the date. "Laundry done" marks every `dirty` item of one location as `clean`.

### Services

- `locations.ts` is the new `LocationService`: `list()`, `create(name)`, `rename(id, name)`, `reorder(ids)`, `setDefault(id)`, `archive(id, moveTo)`. It writes `location`. For the move in `archive` it calls `moveAll(tx, from, to)` from `items.ts` in its transaction, the same way `profile.ts` calls `reinferFitStatus`, so `items.ts` stays the one writer of `item`.
- `ItemService` gets `bulkUpdate(ids, { locationId?, wear? })`: one transaction, every id must be the owner's, or nothing changes. And `markClean(locationId)` for laundry done.
- `ItemService.create` puts an item in the default location when the input names none. `addVariant` copies the location of its base, not the default.
- `ProfileService` gets `currentLocationId` in the profile and in `profileUpdateSchema`. It checks that the location is the owner's and is not archived.
- Update the rules in `ARCHITECTURE.md`: `locations.ts` writes `location`, and reads `item` through `items.ts` only.

## Changes by layer

1. **Migration `0012_locations.sql`.** Make the table and the columns. `location_id` cannot be not null before a backfill, so the migration adds it as nullable and writes the setting `locations_backfill_pending`. `backfillLocations` (`db/index.ts`) runs while that setting exists. For each owner that has items, it makes one `Closet` location, the default, and puts every item of that owner there. Then it deletes the setting. The service enforces not null from then on. Test that a second open changes nothing.

2. **Filters.** `itemFiltersSchema` gets `locationId` (one id, or a list) and `wear` (a list of states). Text search does not match the location name. The filter does that.

3. **Quick add and the item screen.** A `LocationPicker` (`components/shared/location-picker.svelte`): a `NativeSelect` of the locations in their order. Quick add starts on the current location if there is one, else the default, else the location of the closet filter when the user came from a filtered closet (`addUrl` carries it). The item screen shows the location and the wear state for each variant, with a `ToggleGroup` for wear (Clean, Worn, Dirty) and "Last worn" when it is set.

4. **Item card.** A small `Badge` when the wear is `worn` or `dirty`. No badge for clean. When the closet shows more than one location, the card shows the location name in muted text.

5. **Closet.**
   - URL: `location=<id>` (repeatable) and `wear=<state>` (repeatable). With no `location`, the closet shows every location. Add them to `ClosetState`, `parseClosetState`, `closetUrl`, the filter drawer and the active filter badges.
   - **Select mode.** A "Select" button in the closet header. In select mode each card has a `Checkbox`, and a tap selects it in place of opening it. A bar at the bottom shows "3 selected" with **Move to…** (a list of the locations), **Mark as…** (Clean, Worn, Dirty) and Cancel. A card is a group of variants: selecting it selects the variants that the current filter shows, not the hidden ones. The action is one form post to `bulkUpdate`. Then the closet reloads and select mode ends, with a toast: "Moved 3 items to Storage bin".
   - **Laundry done.** With one location filtered and dirty items in it, the filter area shows a "Laundry done" button that calls `markClean`.

6. **Sidebar.** A "Locations" group lists each location with its item count and links to `closetUrl({ location })`. A location switcher at the top of the sidebar sets the current location ("At: Home ▾", with "Everywhere"). It posts to the profile. The web closet does not filter by the current location on its own. The switcher only says where you are, for Claude and for quick add.

7. **Settings.** A "Locations" card: add, rename, reorder (up and down buttons, no drag), make default, archive. Archive opens a `Dialog` that asks where the items go, and names how many there are.

8. **Claude (MCP).**
   - New tool `list_locations`: id, name, default, current, item count. Archived only with `include_archived`.
   - New tools `create_location`, `rename_location`.
   - New tool `move_items`: `ids`, `location`. New tool `set_wear`: `ids`, `wear`. Each one is a `bulkUpdate`.
   - `create_item`, `update_item` and `add_variant` take `location` and `wear`.
   - A `location` input takes an id or a name, ignoring case. An unknown name gets an error that lists the location names.
   - `search_items` and `contact_sheet` take `location` (one, a list, or `"all"`) and `wear`. **With no `location`, they search the current location when one is set.** The result then begins with a line that says so: "Showing items at Cabin, the current location. Pass location: \"all\" to search everywhere." With no current location, they search everywhere.
   - With no `wear` filter, `search_items` leaves out dirty items, and the result says how many it left out. `wear: ["dirty"]` finds them.
   - Every item in the output has `location` (name), `wear` and `last_worn_at`.
   - `get_profile` and `update_profile` have `current_location` (a name, an id, or null for everywhere).
   - Update the tool descriptions. Keep them short. Say in `search_items` that a dirty item is not ready to wear.

9. **Markdown import.** An optional `Location` column, matched by name. An unknown name makes the location. With no column, the item goes to the default.

## Acceptance

1. `locations.test.ts` and the service tests cover: the first `Closet` location and the default, unique names ignoring case, rename, reorder, set default, archive with a move (archived items move too), archive of the default fails, archive of the current location clears it, another user's location acts as unknown everywhere.
2. Item service tests: create goes to the default, add variant copies the base location, `bulkUpdate` all or nothing with a foreign id, wear sets `last_worn_at`, `markClean` touches only dirty items of that location, the location and wear filters.
3. A migration test runs `0012` and the backfill on a database with two owners and checks that each owner has one `Closet` with all their items, and that a second open changes nothing.
4. MCP tests: search defaults to the current location and says so, `"all"` searches everywhere, dirty items are left out and counted, a location by name ignoring case, an unknown name lists the names, `move_items` and `set_wear`.
5. `closet/filters` tests for the new URL parameters, round trip.
6. The four npm commands pass.
7. Screenshots at 390 x 844 and 1280 x 800, light and dark: the closet in select mode with three cards selected and the action bar, the Move to list, the location switcher, the settings card and the archive dialog, an item card with a dirty badge, the item screen with the wear toggle. You looked at each one.
8. On a copy of the live database (`sqlite3 .backup`), the migration runs and every item is in `Closet`.

## Decisions

- The web closet does not start on the current location. It shows every location until you filter. Only Claude defaults to the current location.
- Wear keeps the date only (`last_worn_at`). No wear counter for now.

## Rework: closets in the sidebar, laundry as a hamper

The owner used the first build (beta.16) and changed these parts. Where this section and the text above differ, this section wins.

### Laundry

- Wear has two states: `clean` and `dirty`. `worn` is gone. Migration `0013` turns each `worn` item into `dirty`. An input of "worn" still works as another word for dirty, because a person says "I wore that".
- The point of wear is outfits: Claude must not pick clothes that the owner wore already. So **Claude sees every item**, clean or dirty. `search_items` and `contact_sheet` leave nothing out and add no "left out" note. Each item says its `wear`. The tool descriptions say: do not put a dirty item in an outfit unless the user asks, and call `set_wear` with `dirty` when the user says they wore something.
- `last_worn_at` stays. Dirty sets it to today. Clean keeps it.
- **Laundry** is a screen at `/laundry` with its own sidebar entry and a count of the dirty items. It lists every dirty item of every location, grouped by location when the user has more than one. "Laundry done" marks them all clean. Select mode marks only the chosen ones clean. With nothing dirty, it shows an empty state.
- The item screen has one **Dirty** switch, not a three-way toggle. "Last worn" shows under it when set.
- The closet keeps the Dirty badge on a card and "Mark dirty" and "Mark clean" in select mode. The "Laundry done" banner leaves the closet. The wear filter becomes one "Dirty" choice.

### Closets in the sidebar

- Each live location is a top-level sidebar entry, built like the one "Closet" entry was: its name, its item count, and its categories with counts under it. The "Locations" group at the bottom and the "At:" switcher are gone.
- A category link of a location goes to `/closet?location=<id>&category=<category>`. A user with one location gets the plain addresses, with no `location`, so nothing changes for them.
- Only the location that the closet shows is open. A closed entry opens on a tap, the same as now. An entry hides its categories that have no items, except in the one location a user with a single location has.
- The closet with no `location` still shows every location. The location filter of the closet has "All locations", and the overview links go there. Bulk moves between closets work from that view.
- The closet page of exactly one location has that location's name as its title.
- **I'm here.** Each closet entry has a small menu with "I'm here" (sets the current location) and, on the current one, "I'm not here" (clears it). The current location has a small marker on its entry. Claude still searches the current location first, as before.
