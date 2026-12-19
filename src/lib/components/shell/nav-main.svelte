<script lang="ts">
	// The main entries of the sidebar: Add item, Overview, Closet with its categories, Profile,
	// Settings.
	// From the NavMain of the sidebar-07 block. Closet is a link, so its chevron is a separate
	// button (Sidebar.MenuAction).
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RulerIcon from '@lucide/svelte/icons/ruler';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import type { Category } from '../../shared/types';
	import { page } from '$app/state';
	import { addUrlFor, type NavCategory, type NavSection } from '../../shell/nav';
	import * as Collapsible from '../ui/collapsible';
	import * as Sidebar from '../ui/sidebar';

	let {
		categories,
		active,
		activeCategory
	}: {
		categories: NavCategory[];
		/** The entry of the current address. */
		active: NavSection;
		/** The category of the current closet address, or null. */
		activeCategory: Category | null;
	} = $props();

	let closetOpen = $state(true);

	// A row is 40 px on a phone (the sheet) and 32 px from md:. Text is text-sm.
	const ROW = 'h-10 text-sm md:h-8 data-active:font-semibold';
	const SUB_ROW = 'h-10 text-sm md:h-7 data-active:font-semibold';
</script>

<Sidebar.Group>
	<Sidebar.GroupContent>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					tooltipContent="Add item"
					isActive={active === 'add'}
					class="{ROW} bg-primary font-medium text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground data-active:bg-primary data-active:text-primary-foreground"
				>
					{#snippet child({ props })}
						<a href={addUrlFor(page.url)} {...props}>
							<PlusIcon />
							<span>Add item</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sidebar.GroupContent>
</Sidebar.Group>

<Sidebar.Group>
	<Sidebar.Menu>
		<Sidebar.MenuItem>
			<Sidebar.MenuButton tooltipContent="Overview" isActive={active === 'overview'} class={ROW}>
				{#snippet child({ props })}
					<a href="/" {...props}>
						<LayoutDashboardIcon />
						<span>Overview</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>

		<Collapsible.Root bind:open={closetOpen} class="group/collapsible">
			{#snippet child({ props })}
				<Sidebar.MenuItem {...props}>
					<Sidebar.MenuButton
						tooltipContent="Closet"
						isActive={active === 'closet' && activeCategory === null}
						class={ROW}
					>
						{#snippet child({ props })}
							<a href="/closet" {...props}>
								<ShirtIcon />
								<span>Closet</span>
							</a>
						{/snippet}
					</Sidebar.MenuButton>
					<Collapsible.Trigger>
						{#snippet child({ props })}
							<Sidebar.MenuAction
								class="max-md:top-0! max-md:right-0 max-md:size-10 max-md:w-10"
								{...props}
							>
								<ChevronRightIcon
									class="transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
								/>
								<span class="sr-only">Show or hide the categories</span>
							</Sidebar.MenuAction>
						{/snippet}
					</Collapsible.Trigger>
					<Collapsible.Content>
						<Sidebar.MenuSub>
							{#each categories as item (item.category)}
								<Sidebar.MenuSubItem>
									<Sidebar.MenuSubButton
										isActive={active === 'closet' && activeCategory === item.category}
										class={SUB_ROW}
									>
										{#snippet child({ props })}
											<a href={item.href} {...props}>
												<span class="truncate">{item.label}</span>
												<span class="ms-auto ps-1 text-xs text-muted-foreground tabular-nums">
													{item.count}
												</span>
											</a>
										{/snippet}
									</Sidebar.MenuSubButton>
								</Sidebar.MenuSubItem>
							{/each}
						</Sidebar.MenuSub>
					</Collapsible.Content>
				</Sidebar.MenuItem>
			{/snippet}
		</Collapsible.Root>

		<Sidebar.MenuItem>
			<Sidebar.MenuButton tooltipContent="Profile" isActive={active === 'profile'} class={ROW}>
				{#snippet child({ props })}
					<a href="/profile" {...props}>
						<RulerIcon />
						<span>Profile</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>

		<Sidebar.MenuItem>
			<Sidebar.MenuButton tooltipContent="Settings" isActive={active === 'settings'} class={ROW}>
				{#snippet child({ props })}
					<a href="/settings" {...props}>
						<SettingsIcon />
						<span>Settings</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>
	</Sidebar.Menu>
</Sidebar.Group>
