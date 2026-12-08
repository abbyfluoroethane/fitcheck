<script lang="ts">
	// The app shell around every screen of a signed-in owner.
	import { page } from '$app/state';
	import { AppShell } from '#lib/components/shell/index.ts';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<AppShell
	categories={data.nav.categories}
	total={data.nav.total}
	user={data.user}
	crumbs={page.data.crumbs ?? []}
	sidebarOpen={data.sidebarOpen}
>
	{@render children()}
</AppShell>
