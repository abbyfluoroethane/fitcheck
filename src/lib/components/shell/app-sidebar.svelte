<script lang="ts">
	// The sidebar of the app. From the sidebar-07 block: it collapses to icons on a wide screen
	// and opens as a sheet on a phone.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { ComponentProps } from 'svelte';
	import { navState, openClosetId, type NavCloset } from '../../shell/nav';
	import { Brand } from '../shared';
	import * as Sidebar from '../ui/sidebar';
	import { useSidebar } from '../ui/sidebar';
	import ModeToggle from './mode-toggle.svelte';
	import NavMain from './nav-main.svelte';
	import NavUser from './nav-user.svelte';

	let {
		closets,
		dirty = 0,
		user,
		ref = $bindable(null),
		collapsible = 'icon',
		...restProps
	}: ComponentProps<typeof Sidebar.Root> & {
		/** One closet per live location, in their order. */
		closets: NavCloset[];
		/** The count of dirty items, for the Laundry entry. */
		dirty?: number;
		user: { name: string; email: string | null } | null;
	} = $props();

	const sidebar = useSidebar();

	// The item screen gives its item. The closet of that item is the active one.
	const itemLocationId = $derived.by(() => {
		const item: unknown = page.data.item;
		const id = item && typeof item === 'object' && 'locationId' in item ? item.locationId : null;
		return typeof id === 'string' ? id : null;
	});
	const active = $derived(navState(closets, page.url, itemLocationId));

	// One closet is open: the one that openClosetId names. A tap on a chevron changes it, until
	// the address or the current location names another one. The state is here, not in NavMain,
	// because the sheet of a phone makes NavMain again each time it opens.
	const openByRule = $derived(openClosetId(closets, active));
	let openId = $derived(openByRule);
	const setOpen = (id: string | null) => {
		openId = id;
	};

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
	</Sidebar.Header>
	<Sidebar.Content>
		<NavMain {closets} {dirty} {active} {openId} onOpen={setOpen} />
	</Sidebar.Content>
	<Sidebar.Footer>
		<ModeToggle />
		{#if user}
			<NavUser {user} />
		{/if}
	</Sidebar.Footer>
	<Sidebar.Rail />
</Sidebar.Root>
