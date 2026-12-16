<script lang="ts">
	// A task over the item screen: a Dialog on a wide screen, a Drawer on a phone (docs/ui.md).
	// The body scrolls, the footer stays in view. A submit button in the footer names its form
	// with the `form` attribute, because the footer is not inside the form.
	import type { Snippet } from 'svelte';
	import { IsMobile } from '../../hooks/is-mobile.svelte';
	import * as Dialog from '../ui/dialog';
	import * as Drawer from '../ui/drawer';

	let {
		open = $bindable(false),
		title,
		description,
		children,
		footer
	}: {
		open?: boolean;
		title: string;
		description?: string;
		children: Snippet;
		footer?: Snippet;
	} = $props();

	const mobile = new IsMobile();
	const titleClass = 'font-heading text-lg font-semibold tracking-tight';
</script>

{#if mobile.current}
	<Drawer.Root bind:open>
		<Drawer.Content class="text-sm data-[vaul-drawer-direction=bottom]:max-h-[90svh]">
			<Drawer.Header class="text-left">
				<Drawer.Title class={titleClass}>{title}</Drawer.Title>
				{#if description}<Drawer.Description>{description}</Drawer.Description>{/if}
			</Drawer.Header>
			<div class="flex min-h-0 flex-col gap-4 overflow-y-auto px-4 pb-2">{@render children()}</div>
			{#if footer}
				<Drawer.Footer class="flex-col-reverse pb-[max(env(safe-area-inset-bottom),1rem)]">
					{@render footer()}
				</Drawer.Footer>
			{/if}
		</Drawer.Content>
	</Drawer.Root>
{:else}
	<Dialog.Root bind:open>
		<Dialog.Content class="flex max-h-[90svh] flex-col gap-5 p-6 text-sm sm:max-w-md">
			<Dialog.Header class="pe-8">
				<Dialog.Title class={titleClass}>{title}</Dialog.Title>
				{#if description}<Dialog.Description>{description}</Dialog.Description>{/if}
			</Dialog.Header>
			<div class="-mx-1 flex min-h-0 flex-col gap-4 overflow-y-auto px-1">{@render children()}</div>
			{#if footer}<Dialog.Footer>{@render footer()}</Dialog.Footer>{/if}
		</Dialog.Content>
	</Dialog.Root>
{/if}
