<script lang="ts">
	// The sidebar of the app. From the sidebar-07 block: it collapses to icons on a wide screen
	// and opens as a sheet on a phone.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { ComponentProps } from 'svelte';
	import { CLOSET_PATH, parseClosetState } from '../../closet/filters';
	import { navSection, onlyLocation, type NavCategory, type NavLocation } from '../../shell/nav';
	import { Brand } from '../shared';
	import * as Sidebar from '../ui/sidebar';
	import { useSidebar } from '../ui/sidebar';
	import LocationSwitcher from './location-switcher.svelte';
	import ModeToggle from './mode-toggle.svelte';
	import NavLocations from './nav-locations.svelte';
	import NavMain from './nav-main.svelte';
	import NavUser from './nav-user.svelte';

	let {
		categories,
		locations = [],
		currentLocationId = null,
		user,
		ref = $bindable(null),
		collapsible = 'icon',
		...restProps
	}: ComponentProps<typeof Sidebar.Root> & {
		categories: NavCategory[];
		/** The live locations. The switcher and the Locations group show from two. */
		locations?: NavLocation[];
		currentLocationId?: string | null;
		user: { name: string; email: string | null } | null;
	} = $props();

	const sidebar = useSidebar();
	const active = $derived(navSection(page.url.pathname));
	const activeCategory = $derived(
		page.url.pathname === CLOSET_PATH
			? parseClosetState(new URLSearchParams(page.url.search)).category
			: null
	);

	const onCloset = $derived(page.url.pathname === CLOSET_PATH);
	const activeLocation = $derived(
		onCloset ? onlyLocation(new URLSearchParams(page.url.search)) : null
	);
	const showLocations = $derived(locations.length > 1);

	// On a phone the sidebar is a sheet. Close it when a link opens a screen.
	afterNavigate(() => sidebar.setOpenMobile(false));
</script>

<Sidebar.Root bind:ref {collapsible} {...restProps}>
	<Sidebar.Header>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton size="lg" tooltipContent="Overview">
					{#snippet child({ props })}
						<a href="/" {...props}>
							<Brand />
							<span class="truncate font-heading text-xl leading-none font-semibold tracking-tight">
								fitcheck
							</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
		{#if showLocations}
			<LocationSwitcher {locations} currentId={currentLocationId} />
		{/if}
	</Sidebar.Header>
	<Sidebar.Content>
		<NavMain {categories} {active} {activeCategory} />
		{#if showLocations}
			<NavLocations {locations} activeId={activeLocation} />
		{/if}
	</Sidebar.Content>
	<Sidebar.Footer>
		<ModeToggle />
		{#if user}
			<NavUser {user} />
		{/if}
	</Sidebar.Footer>
	<Sidebar.Rail />
</Sidebar.Root>
