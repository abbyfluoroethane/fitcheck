# fitcheck UI

The UI is shadcn-svelte with its defaults. This file says what we took from the shadcn-svelte docs, how the components got here, and the rules for every screen.

## Decisions

| Topic       | Decision                                                                 | Source                                                                          |
| ----------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Style       | `vega`, the classic shadcn look. It is the first choice of `init`        | [CLI](https://shadcn-svelte.com/docs/cli)                                       |
| Base color  | Neutral, OKLCH variables, radius `0.625rem`                              | [Theming](https://shadcn-svelte.com/docs/theming)                               |
| Font        | Inter (`@fontsource-variable/inter`), the font of the `vega` preset      | [CLI](https://shadcn-svelte.com/docs/cli)                                       |
| Icons       | `@lucide/svelte`, one import per icon: `@lucide/svelte/icons/<name>`     | [Manual installation](https://shadcn-svelte.com/docs/installation/manual)       |
| Class merge | `cn` from the `cn` package, exported again by `src/lib/utils.ts`         | [Manual installation](https://shadcn-svelte.com/docs/installation/manual)       |
| Color mode  | `mode-watcher`: `ModeWatcher` in the root layout, light, dark and system | [Dark mode](https://shadcn-svelte.com/docs/dark-mode/svelte)                    |
| Navigation  | The `sidebar-07` block: a sidebar that collapses to icons                | [Blocks](https://www.shadcn-svelte.com/blocks)                                  |
| Sidebar     | `Sidebar.Provider`, `Sidebar.Inset`, `Sidebar.Trigger`, `useSidebar()`   | [Sidebar](https://shadcn-svelte.com/docs/components/sidebar)                    |
| Toasts      | `Toaster` in the root layout, `toast` from `svelte-sonner`               | [Sonner](https://shadcn-svelte.com/docs/components/sonner)                      |
| Forms       | `Field` parts around each control                                        | [Field](https://shadcn-svelte.com/docs/components/field)                        |
| Empty state | `Empty` parts                                                            | [Empty](https://shadcn-svelte.com/docs/components/empty)                        |
| Status      | `ToggleGroup`, `type="single"`, `variant="outline"`                      | [Toggle Group](https://shadcn-svelte.com/docs/components/toggle-group)          |
| Config      | `components.json` with the `#lib` aliases                                | [components.json](https://shadcn-svelte.com/docs/components-json)               |
| Install     | SvelteKit steps: aliases, `init`, `add`                                  | [SvelteKit installation](https://shadcn-svelte.com/docs/installation/sveltekit) |

The index of all doc pages is <https://shadcn-svelte.com/llms.txt>. Each page also has a markdown form: add `.md` to its address.

fluorokit is gone: the package, its CSS, the `fk-` classes, the Pivot and its fonts.

## How the components got here

The shadcn-svelte CLI (`shadcn-svelte@1.8.2`) installed every file in `src/lib/components/ui/`, `src/lib/hooks/`, `src/lib/utils.ts` and the theme in `src/app.css`. Nobody copied a file by hand.

The shell where this ran cannot reach `shadcn-svelte.com`. So the CLI read a local copy of the registry:

1. Clone <https://github.com/huntabyte/shadcn-svelte> (commit `7da90a3`). The built registry is in `docs/static/registry/`.
2. Run `docs/registry/server.ts` from a directory that has `shadcn-svelte`, `zod` and `tsx` installed. It serves the registry files and the `/init` endpoint that `init` needs. `/init` runs `buildRegistryBase` from the clone, the same code as the real site.
3. Point the CLI at it with the `REGISTRY_URL` env var. `docs/registry/cli.sh` does this and gives the CLI a terminal, because its prompts need one.

```sh
npx tsx docs/registry/server.ts /path/to/shadcn-svelte 4873 &
docs/registry/cli.sh "$PWD" init --preset vega --base-color neutral --css src/app.css \
  --lib-alias "'#lib'" --components-alias "'#lib/components'" --utils-alias "'#lib/utils'" \
  --hooks-alias "'#lib/hooks'" --ui-alias "'#lib/components/ui'" --no-reinstall
docs/registry/cli.sh "$PWD" add -y -o sidebar-07 login-03 <component names>
```

With a network that reaches `shadcn-svelte.com`, plain `npx shadcn-svelte@latest add <name>` works, because `components.json` names the real registry.

The CLI writes `#lib/...` imports, because `components.json` has the `#lib` aliases and the CLI reads `imports` in `package.json`. So there is one alias in the project, and no `$lib`.

The blocks `sidebar-07` and `login-03` put files in `src/lib/components/` and `src/routes/`. The architect moved and changed them:

- `sidebar-07` became `src/lib/components/shell/` (app sidebar, nav main, nav user, header). The team switcher and the projects list are gone.
- `login-03` is in `src/lib/components/auth/login-form.svelte`, as the CLI wrote it. Work package D turns it into the fitcheck login.

Installed components: accordion, alert, alert-dialog, aspect-ratio, avatar, badge, breadcrumb, button, button-group, card, checkbox, collapsible, command, dialog, drawer, dropdown-menu, empty, field, input, input-group, item, kbd, label, native-select, pagination, popover, progress, radio-group, scroll-area, select, separator, sheet, sidebar, skeleton, sonner, spinner, switch, table, tabs, textarea, toggle, toggle-group, tooltip. The hook is `is-mobile`.

Builders do not run the CLI. If a screen needs one more component, say so in the report.

## Structure

```text
src/app.css                         the theme (CLI output)
src/lib/utils.ts                    cn and the helper types (CLI output)
src/lib/hooks/                      is-mobile (CLI output)
src/lib/components/ui/              shadcn-svelte components (CLI output, do not edit)
src/lib/components/shell/           the app shell, from sidebar-07
src/lib/components/shared/          fitcheck components that every screen shares
src/lib/components/<area>/          components of one work package
src/lib/shell/nav.ts                PageMeta, Crumb, addresses, sidebar data
src/lib/shared/status.ts            how each status looks
src/routes/+layout.svelte           styles, ModeWatcher, Toaster
src/routes/(app)/+layout.svelte     the app shell, for the screens of the owner
src/routes/(app)/                   overview, closet, add, items/[id], settings
src/routes/setup, src/routes/auth   screens with no sidebar
```

File names of components are kebab-case, like the shadcn-svelte files.

## The app shell

`(app)/+layout.svelte` puts `AppShell` around a screen: `Sidebar.Provider`, the sidebar, `Sidebar.Inset` with the header, then the screen.

- Sidebar entries: Add item (primary), Overview, Closet with the eight categories and their counts, Settings. The footer has the theme menu and the owner with a menu (settings, sign out).
- On a wide screen the sidebar collapses to icons: the trigger, the rail, or Ctrl+B / Cmd+B. The `sidebar_state` cookie keeps the state, and `(app)/+layout.server.ts` reads it for the first paint.
- Under 768 px the sidebar is a Sheet that the `Sidebar.Trigger` opens. It closes after a navigation. There is no bottom tab bar. The header also shows an Add button on a phone.
- The counts come from `ItemService.listSections()` in `(app)/+layout.server.ts`. The load depends on `app:counts`. A form action reloads it. After a change with no form action, call `invalidate('app:counts')`.

### What a screen gives the shell

Every `+page.server.ts` under `(app)` returns a `PageMeta` (`src/lib/shell/nav.ts`) next to its own data:

```ts
const meta: PageMeta = {
	title: 'Tops',
	crumbs: [{ label: 'Closet', href: '/closet' }, { label: 'Tops' }]
};
return { ...meta, ...data };
```

The root layout puts `title` in the browser tab. The header shows `crumbs`. The last crumb is the screen and has no `href`. On a phone only the last crumb shows. A screen does not write its own `<title>`.

### Addresses

| Screen    | Address                                                                                                                                            | Helper                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Overview  | `/`                                                                                                                                                | `HOME_PATH`                       |
| Closet    | `/closet?category=&section=&color=&sizeSystem=&size=&tag=&status=&q=&archived=1`, plus one parameter per style value (`cut=straight&cut=wide_leg`) | `closetUrl()` in `closet/filters` |
| Item      | `/items/<id>`                                                                                                                                      | `itemUrl(id)` in `shell/nav`      |
| Quick add | `/add?category=&section=`                                                                                                                          | `addUrl()` in `shell/nav`         |
| Settings  | `/settings`                                                                                                                                        | `SETTINGS_PATH`                   |
| Setup     | `/setup?step=<id>`                                                                                                                                 | `stepUrl()` in `setup/steps`      |
| Login     | `/auth/login?returnTo=`                                                                                                                            |                                   |

Links are plain `href` values from these helpers. fitcheck has no base path, so `resolve()` from `$app/paths` is not needed, and its lint rule is off.

## Shared components

Import them from `#lib/components/shared/index.ts`. A builder does not change them in silence. If a change is necessary, make it and describe it first in the report.

| Component          | Props                                                                           | Use                                                                     |
| ------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `Page`             | `width?: 'full' \| 'narrow'`, `class?`, children                                | The body of every screen in the shell. `narrow` is one column, 42 rem   |
| `PageHeader`       | `title`, `description?`, `actions?` (snippet), `class?`                         | The `h1` of a screen with its buttons                                   |
| `SectionHeading`   | `title`, `count?`, `action?` (snippet), `class?`                                | The `h2` of a part of a screen                                          |
| `ItemGrid`         | `class?`, children                                                              | The dense grid: 3 columns on a phone, more with more room               |
| `ItemCard`         | `item: Item`, `showSection?`, `showStatus?: 'attention' \| 'always' \| 'never'` | One item in a grid: 3:4 photo, name, section, badge. A link to the item |
| `ItemPhoto`        | `photoId`, `category?`, `alt?`, `variant?`, `loading?`, `class?`                | One photo in a 3:4 `AspectRatio`, or the placeholder                    |
| `PhotoPlaceholder` | `category?`, `class?`                                                           | Fills a box when there is no photo                                      |
| `CategoryIcon`     | `category`, `class?`                                                            | The icon of a category                                                  |
| `StatusBadge`      | `status`, `class?`                                                              | The status as a `Badge`                                                 |
| `StatusToggle`     | `bind:value`, `name?`, `onValueChange?`, `disabled?`, `size?`, `class?`         | The status quick switch. With `name` it posts in a form                 |
| `CenteredPage`     | `width?: 'sm' \| 'lg'`, `class?`, children                                      | A screen with no sidebar: login, setup, errors                          |
| `Brand`            | `class?`                                                                        | The app mark                                                            |

Status looks are in `src/lib/shared/status.ts`: love is `default`, OK is `secondary`, rarely worn is `outline`, donate is `destructive`.

## Which component for which job

| Job                                   | Component                                                                         |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| An action                             | `Button`. One `default` button per screen. Others are `outline` or `ghost`        |
| A link that looks like a button       | `Button` with `href`                                                              |
| A form field                          | `Field.Field` with `Field.Label`, the control, `Field.Description`, `Field.Error` |
| A group of fields                     | `Field.Group`. With a legend: `Field.Set` and `Field.Legend`                      |
| Text input                            | `Input`, `Textarea`. With an icon or a button inside: `InputGroup`                |
| One of a few choices, all in view     | `ToggleGroup` (`type="single"`) or `RadioGroup`                                   |
| One of many choices                   | `NativeSelect` on a phone-first form. `Select` when the list needs more than text |
| Pick or type a value (section, color) | `Popover` with `Command` (the combobox pattern)                                   |
| On or off                             | `Switch` for a setting that applies at once. `Checkbox` in a form                 |
| A box of related content              | `Card`                                                                            |
| A row in a list                       | `Item` (`Item.Root`, `Item.Media`, `Item.Content`, `Item.Actions`)                |
| Nothing to show                       | `Empty` with one action                                                           |
| A tag, a status, a count              | `Badge`                                                                           |
| A message in the page                 | `Alert`. `variant="destructive"` for an error                                     |
| The result of an action               | `toast` from `svelte-sonner`                                                      |
| Confirm a change that loses data      | `AlertDialog`                                                                     |
| A task over the page                  | `Dialog` on a wide screen, `Drawer` on a phone (filters, photo actions)           |
| A menu of actions                     | `DropdownMenu`                                                                    |
| Loading                               | `Skeleton` for content, `Spinner` in a button                                     |
| Steps                                 | A row of numbered steps in the setup package, with `Progress` on a phone          |
| A photo frame                         | `ItemPhoto`, or `AspectRatio` with `ratio={3 / 4}`                                |

## Rules

### Look

- Use the theme colors through Tailwind: `bg-background`, `text-muted-foreground`, `bg-primary`, `border`. Do not write a hex or OKLCH color in a component.
- Do not add a font, a shadow style or a radius. Use what the components have.
- Type: `text-2xl font-semibold tracking-tight` for the `h1` (in `PageHeader`), `text-sm font-medium` for an `h2` (in `SectionHeading`), `text-sm` for body text, `text-xs text-muted-foreground` for small notes.
- Spacing: `gap-6` between the parts of a screen, `gap-3` or `gap-4` in a part, `gap-2` between a control and its neighbor. `Page` sets the padding of a screen. Do not add an outer padding.
- Photos are 3:4, `object-cover`, `rounded-lg`.
- A touch target is at least 36 px high. On a phone-first screen (quick add) use `size="lg"` for the main buttons.

### Color mode

- `ModeWatcher` sets `class="dark"` on `<html>`. Style dark with the `dark:` variant only when a theme color does not do the job.
- Change the mode with `setMode('light')`, `setMode('dark')`, `resetMode()` from `mode-watcher`. Read it with `mode.current` or `userPrefersMode.current`.
- Look at every screen in light and in dark.

### Phone

- Design for 390 px first. Then check 1280 px.
- The base layout is one column. Add columns with `sm:`, `md:`, `lg:`.
- Use `useSidebar().isMobile` or `IsMobile` from `#lib/hooks/is-mobile.svelte.ts` to pick a `Drawer` or a `Dialog`.
- Keep the bottom of a screen clear of the home bar: `Page` adds `env(safe-area-inset-bottom)`.

### Forms

- Reads are in `load`. Writes are form actions with `use:enhance`. The app needs JavaScript.
- A control that is not a native input needs a hidden input to post its value. `StatusToggle` does this with `name`. `Select` from bits-ui does it with its `name` prop.
- On `fail(400, { issues, values })`: set `data-invalid` on the `Field.Field`, `aria-invalid` on the control, and show the message in `Field.Error`. Keep what the user typed.
- Error text says what is wrong and what to do.

### Toasts

- `Toaster` is in the root layout, at the top center.
- Call `toast.success('Saved White tee')` after a save that leaves the user on the same screen. Call `toast.error(...)` for a failure that has no field.
- A toast is short and has no period. An error that the user must fix in a field goes next to the field, not in a toast.

### Empty states

Every list has an empty state made of `Empty.Root`, `Empty.Header` (`Empty.Media variant="icon"`, `Empty.Title`, `Empty.Description`) and `Empty.Content` with one action. Say what is missing and offer the next step.

### Words

Sentence case for every label. One name for one thing: Overview, Closet, Item, Add item, Settings, Status, Section, Category. Category and status labels come from `CATEGORY_LABELS` and `STATUS_LABELS`.

## Screenshots

Playwright with the system Chrome takes the screenshots. It is not a dependency of the project.

```sh
DEV_AUTH_BYPASS=1 ORIGIN=http://localhost:5199 DATABASE_PATH=/tmp/fc/fitcheck.db \
  PHOTOS_DIR=/tmp/fc/photos npx vite dev --port 5199 --strictPort
```

```js
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
const context = await browser.newContext({
	viewport: { width: 390, height: 844 },
	colorScheme: 'dark'
});
```

`colorScheme` picks light or dark, because the default mode is system. Take each screen at 390 x 844 and 1280 x 800, in light and in dark. Look at each picture.
