<script lang="ts">
	// The app shell around every screen of a signed-in owner.
	import { page } from '$app/state';
	import { AppShell } from '#lib/components/shell/index.ts';
	import type { Crumb } from '#lib/shell/nav.ts';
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
	closets={data.nav.closets}
	dirty={data.nav.dirty}
	user={data.user}
	{crumbs}
	sidebarOpen={data.sidebarOpen}
>
	{@render children()}
</AppShell>
