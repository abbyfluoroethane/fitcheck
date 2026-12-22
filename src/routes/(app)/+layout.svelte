<script lang="ts">
	// The app shell around every screen of a signed-in owner.
	import { page } from '$app/state';
	import { AppShell } from '#lib/components/shell/index.ts';
	import { locationNav, type Crumb } from '#lib/shell/nav.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// An error screen has no page data, so it gets its own crumbs.
	const crumbs: Crumb[] = $derived(
		page.error
			? [
					{ label: 'Closet', href: '/closet' },
					{ label: page.status === 404 ? 'Not found' : 'Error' }
				]
			: (page.data.crumbs ?? [])
	);
</script>

<AppShell
	categories={data.nav.categories}
	locations={locationNav(data.locations)}
	currentLocationId={data.currentLocationId}
	user={data.user}
	{crumbs}
	sidebarOpen={data.sidebarOpen}
>
	{@render children()}
</AppShell>
