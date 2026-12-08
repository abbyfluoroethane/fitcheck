<script lang="ts">
	// The app shell: the sidebar, the header and the screen. From the page of the sidebar-07 block.
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import type { Crumb, NavCategory } from '../../shell/nav';
	import * as Sidebar from '../ui/sidebar';
	import AppHeader from './app-header.svelte';
	import AppSidebar from './app-sidebar.svelte';

	let {
		categories,
		total,
		user,
		crumbs,
		sidebarOpen = true,
		children
	}: {
		categories: NavCategory[];
		total: number;
		user: { name: string; email: string | null } | null;
		crumbs: Crumb[];
		/** The state of the sidebar from its cookie, so the first paint is right. */
		sidebarOpen?: boolean;
		children: Snippet;
	} = $props();

	// svelte-ignore state_referenced_locally
	let open = $state(sidebarOpen);
</script>

<Sidebar.Provider bind:open>
	<AppSidebar {categories} {total} {user} />
	<Sidebar.Inset>
		<AppHeader {crumbs} showAdd={page.url.pathname !== '/add'} />
		{@render children()}
	</Sidebar.Inset>
</Sidebar.Provider>
