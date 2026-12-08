<script lang="ts">
	// The bar over every screen in the app shell: the sidebar trigger, the breadcrumb and the
	// add button. From the header of the sidebar-07 block.
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import { addUrlFor, type Crumb } from '../../shell/nav';
	import * as Breadcrumb from '../ui/breadcrumb';
	import { Button } from '../ui/button';
	import { Separator } from '../ui/separator';
	import * as Sidebar from '../ui/sidebar';

	let {
		crumbs,
		showAdd = true
	}: {
		crumbs: Crumb[];
		/** Hides the add button, for the quick add screen. */
		showAdd?: boolean;
	} = $props();
</script>

<header
	class="sticky top-0 z-10 shrink-0 bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm"
>
	<div
		class="flex h-14 items-center gap-2 px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12"
	>
		<Sidebar.Trigger class="-ms-1" />
		<Separator orientation="vertical" class="me-2 data-vertical:h-4 data-vertical:self-auto" />
		<Breadcrumb.Root class="min-w-0 flex-1">
			<Breadcrumb.List class="flex-nowrap">
				{#each crumbs as crumb, index (index)}
					{#if index < crumbs.length - 1}
						<Breadcrumb.Item class="hidden md:block">
							{#if crumb.href}
								<Breadcrumb.Link href={crumb.href}>{crumb.label}</Breadcrumb.Link>
							{:else}
								{crumb.label}
							{/if}
						</Breadcrumb.Item>
						<Breadcrumb.Separator class="hidden md:block" />
					{:else}
						<Breadcrumb.Item class="min-w-0">
							<Breadcrumb.Page class="truncate">{crumb.label}</Breadcrumb.Page>
						</Breadcrumb.Item>
					{/if}
				{/each}
			</Breadcrumb.List>
		</Breadcrumb.Root>
		{#if showAdd}
			<Button href={addUrlFor(page.url)} size="sm" variant="outline" class="md:hidden">
				<PlusIcon />
				Add
			</Button>
		{/if}
	</div>
</header>
