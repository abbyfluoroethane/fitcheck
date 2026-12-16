<script lang="ts">
	// One section of the edit form: a Field.Set with a legend. With `collapsible` (a phone) the
	// legend is a full-width button that shows the current values when the section is closed.
	// The fields stay mounted when it is closed, so they post with the form.
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import type { Snippet } from 'svelte';
	import { GROUP_LABEL } from '../../item-form/look';
	import { cn } from '../../utils';
	import * as Collapsible from '../ui/collapsible';
	import * as Field from '../ui/field';

	let {
		legend,
		summary = null,
		collapsible = false,
		open = $bindable(true),
		invalid = false,
		class: className,
		children
	}: {
		legend: string;
		/** The current values in one line, shown on the closed section. */
		summary?: string | null;
		collapsible?: boolean;
		open?: boolean;
		/** A field in the section has an issue: the legend is red. */
		invalid?: boolean;
		class?: string;
		children: Snippet;
	} = $props();

	const shown = $derived(!collapsible || open);
</script>

<Field.Set class={cn('min-w-0 gap-4', className)}>
	{#if collapsible}
		<Field.Legend class="sr-only">{legend}</Field.Legend>
		<Collapsible.Root bind:open class="flex flex-col gap-4">
			<Collapsible.Trigger
				class="-mx-2 flex min-h-11 items-center gap-3 rounded-md px-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
			>
				<span class="flex min-w-0 flex-1 flex-col gap-0.5" aria-hidden="true">
					<span class={cn(GROUP_LABEL, invalid && 'text-destructive')}>{legend}</span>
					{#if !open}
						<span
							class={cn('truncate text-sm', summary ? 'text-foreground' : 'text-muted-foreground')}
						>
							{summary ?? 'Not set'}
						</span>
					{/if}
				</span>
				<span class="sr-only">{legend}</span>
				<ChevronDownIcon
					class={cn(
						'size-4 shrink-0 text-muted-foreground transition-transform',
						open && 'rotate-180'
					)}
					aria-hidden="true"
				/>
			</Collapsible.Trigger>
			<Collapsible.Content forceMount>
				{#snippet child({ props })}
					<div {...props} class={cn('flex flex-col gap-4', !shown && 'hidden')}>
						{@render children()}
					</div>
				{/snippet}
			</Collapsible.Content>
		</Collapsible.Root>
	{:else}
		<Field.Legend class={cn(GROUP_LABEL, 'mb-4', invalid && 'text-destructive')}>
			{legend}
		</Field.Legend>
		<div class="flex flex-col gap-4">
			{@render children()}
		</div>
	{/if}
</Field.Set>
