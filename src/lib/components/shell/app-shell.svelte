<script lang="ts">
	// The app shell: the sidebar, the header and the screen. From the page of the sidebar-07 block.
	// The first tab stop is a link that skips the sidebar and the header.
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import type { Crumb, NavCategory, NavLocation } from '../../shell/nav';
	import * as Sidebar from '../ui/sidebar';
	import AppHeader from './app-header.svelte';
	import AppSidebar from './app-sidebar.svelte';

	let {
		categories,
		locations = [],
		currentLocationId = null,
		user,
		crumbs,
		sidebarOpen = true,
		children
	}: {
		categories: NavCategory[];
		locations?: NavLocation[];
		/** The current location of the profile, or null for everywhere. */
		currentLocationId?: string | null;
		user: { name: string; email: string | null } | null;
		crumbs: Crumb[];
		/** The state of the sidebar from its cookie, so the first paint is right. */
		sidebarOpen?: boolean;
		children: Snippet;
	} = $props();

	// svelte-ignore state_referenced_locally
	let open = $state(sidebarOpen);
</script>

<a
	href="#content"
	class="sr-only z-50 rounded-md bg-background text-sm font-medium ring-2 ring-ring focus:not-sr-only focus:fixed focus:start-3 focus:top-[max(env(safe-area-inset-top),0.75rem)] focus:px-3 focus:py-2"
>
	Skip to content
</a>
<Sidebar.Provider bind:open>
	<AppSidebar {categories} {locations} {currentLocationId} {user} />
	<Sidebar.Inset>
		<AppHeader {crumbs} showAdd={page.url.pathname !== '/add'} />
		<div id="content" tabindex="-1" class="flex flex-1 flex-col outline-none">
			{@render children()}
		</div>
	</Sidebar.Inset>
</Sidebar.Provider>
