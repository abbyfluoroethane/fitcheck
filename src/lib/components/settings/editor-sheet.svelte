<script lang="ts">
	// The editor of one setting over the settings screen: a Dialog on a wide screen, a Drawer on a
	// phone (docs/ui.md). The footer holds the buttons. A submit button in the footer names its
	// form with the `form` attribute, because the footer is not inside the form.
	import type { Snippet } from 'svelte';
	import * as Dialog from '../ui/dialog';
	import * as Drawer from '../ui/drawer';
	import { IsMobile } from '../../hooks/is-mobile.svelte';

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
		footer: Snippet;
	} = $props();

	const mobile = new IsMobile();
</script>

{#if mobile.current}
	<Drawer.Root bind:open>
		<Drawer.Content class="text-sm">
			<Drawer.Header class="group-data-[vaul-drawer-direction=bottom]/drawer-content:text-left">
				<Drawer.Title class="font-heading text-lg font-semibold tracking-tight">
					{title}
				</Drawer.Title>
				{#if description}<Drawer.Description>{description}</Drawer.Description>{/if}
			</Drawer.Header>
			<div class="flex flex-col gap-4 overflow-y-auto px-4">{@render children()}</div>
			<Drawer.Footer class="flex-col-reverse pb-[max(env(safe-area-inset-bottom),1rem)]">
				{@render footer()}
			</Drawer.Footer>
		</Drawer.Content>
	</Drawer.Root>
{:else}
	<Dialog.Root bind:open>
		<Dialog.Content class="gap-5 p-6 text-sm sm:max-w-md">
			<Dialog.Header>
				<Dialog.Title class="font-heading text-lg font-semibold tracking-tight">
					{title}
				</Dialog.Title>
				{#if description}<Dialog.Description>{description}</Dialog.Description>{/if}
			</Dialog.Header>
			<div class="flex flex-col gap-4">{@render children()}</div>
			<Dialog.Footer>{@render footer()}</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
{/if}
