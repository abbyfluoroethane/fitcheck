<script lang="ts">
	// The sidebar of the app. From the sidebar-07 block: it collapses to icons on a wide screen
	// and opens as a sheet on a phone.
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { ComponentProps } from 'svelte';
	import { parseClosetState } from '../../closet/filters';
	import { navSection, type NavCategory } from '../../shell/nav';
	import { Brand } from '../shared';
	import * as Sidebar from '../ui/sidebar';
	import { useSidebar } from '../ui/sidebar';
	import ModeToggle from './mode-toggle.svelte';
	import NavMain from './nav-main.svelte';
	import NavUser from './nav-user.svelte';

	let {
		categories,
		total,
		user,
		ref = $bindable(null),
		collapsible = 'icon',
		...restProps
	}: ComponentProps<typeof Sidebar.Root> & {
		categories: NavCategory[];
		total: number;
		user: { name: string; email: string | null } | null;
	} = $props();

	const sidebar = useSidebar();
	const active = $derived(navSection(page.url.pathname));
	const activeCategory = $derived(
		page.url.pathname === '/closet'
			? parseClosetState(new URLSearchParams(page.url.search)).category
			: null
	);

	// On a phone the sidebar is a sheet. Close it when a link opens a screen.
	afterNavigate(() => sidebar.setOpenMobile(false));
</script>

<Sidebar.Root bind:ref {collapsible} {...restProps}>
	<Sidebar.Header>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton size="lg">
					{#snippet child({ props })}
						<a href="/" {...props}>
							<Brand />
							<div class="grid flex-1 text-start text-sm leading-tight">
								<span class="truncate font-medium">fitcheck</span>
								<span class="truncate text-xs">{total} {total === 1 ? 'item' : 'items'}</span>
							</div>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sidebar.Header>
	<Sidebar.Content>
		<NavMain {categories} {active} {activeCategory} />
	</Sidebar.Content>
	<Sidebar.Footer>
		<ModeToggle />
		{#if user}
			<NavUser {user} />
		{/if}
	</Sidebar.Footer>
	<Sidebar.Rail />
</Sidebar.Root>
