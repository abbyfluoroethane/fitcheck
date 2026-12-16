<script lang="ts">
	// The bar over every screen in the app shell: the sidebar trigger, the breadcrumb and the
	// add button. From the header of the sidebar-07 block.
	// On a phone the h1 of the screen already shows its title, so the header shows a back link to
	// the parent crumb (or the brand on a top-level screen). The full breadcrumb starts at md:.
	import ChevronLeftIcon from '@lucide/svelte/icons/chevron-left';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import { addUrlFor, backCrumb, type Crumb } from '../../shell/nav';
	import { Brand } from '../shared';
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

	const back = $derived(backCrumb(crumbs));

	// The border under the header shows once the screen scrolls under it.
	let scrollY = $state(0);
</script>

<svelte:window bind:scrollY />

<header
	data-scrolled={scrollY > 0 ? '' : undefined}
	class="sticky top-0 z-10 shrink-0 border-b border-transparent bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur-sm transition-colors data-scrolled:border-border"
>
	<div
		class="flex h-14 items-center gap-1 px-3 transition-[width,height] ease-linear md:gap-2 md:px-4 group-has-data-[collapsible=icon]/sidebar-wrapper:md:h-12"
	>
		<Sidebar.Trigger class="size-10 md:-ms-1 md:size-7 [&_svg]:size-5! md:[&_svg]:size-4!" />

		<!-- Phone: a back link to the parent, or the brand on a top-level screen. -->
		<div class="flex min-w-0 flex-1 items-center md:hidden">
			{#if back}
				<a
					href={back.href}
					class="-ms-1 flex h-10 min-w-0 items-center gap-0.5 rounded-md pe-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
				>
					<ChevronLeftIcon class="size-5 shrink-0" aria-hidden="true" />
					<span class="truncate">{back.label}</span>
				</a>
			{:else}
				<a
					href="/"
					class="flex h-10 items-center rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
				>
					<Brand wordmark />
				</a>
			{/if}
		</div>

		<!-- From md: the full breadcrumb. -->
		{#if crumbs.length > 0}
			<Separator
				orientation="vertical"
				class="me-2 hidden md:block data-vertical:h-4 data-vertical:self-auto"
			/>
			<Breadcrumb.Root class="hidden min-w-0 flex-1 md:block">
				<Breadcrumb.List class="flex-nowrap">
					{#each crumbs as crumb, index (index)}
						{#if index < crumbs.length - 1}
							<Breadcrumb.Item>
								{#if crumb.href}
									<Breadcrumb.Link href={crumb.href}>{crumb.label}</Breadcrumb.Link>
								{:else}
									{crumb.label}
								{/if}
							</Breadcrumb.Item>
							<Breadcrumb.Separator />
						{:else}
							<Breadcrumb.Item class="min-w-0">
								<Breadcrumb.Page class="truncate">{crumb.label}</Breadcrumb.Page>
							</Breadcrumb.Item>
						{/if}
					{/each}
				</Breadcrumb.List>
			</Breadcrumb.Root>
		{:else}
			<div class="hidden flex-1 md:block"></div>
		{/if}

		{#if showAdd}
			<Button href={addUrlFor(page.url)} variant="outline" class="h-10 gap-1.5 px-3 md:hidden">
				<PlusIcon aria-hidden="true" />
				Add
			</Button>
		{/if}
	</div>
</header>
