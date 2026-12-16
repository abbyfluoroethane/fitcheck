<script lang="ts">
	// One part of the settings screen. On a phone it is a plain section: an h2, a short line and
	// the content, with a hairline over it (from the list around it). From md: it is a card.
	// A collapsible section is closed on a phone until its heading is tapped. From md: it is open.
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import type { Snippet } from 'svelte';
	import { SectionHeading } from '../shared';
	import * as Card from '../ui/card';
	import * as Collapsible from '../ui/collapsible';
	import { cn } from '../../utils';

	let {
		title,
		description,
		action,
		collapsible = false,
		children,
		class: className
	}: {
		title: string;
		description?: string;
		/** A link or a button at the right of the heading. */
		action?: Snippet;
		/** Closed on a phone until the heading is tapped. */
		collapsible?: boolean;
		children: Snippet;
		class?: string;
	} = $props();

	let open = $state(false);
</script>

{#snippet heading()}
	<div class={cn('flex flex-col gap-1 px-(--card-spacing)', collapsible && 'max-md:hidden')}>
		<SectionHeading {title} {action} class="items-center" />
		{#if description}<p class="text-sm text-muted-foreground">{description}</p>{/if}
	</div>
{/snippet}

{#snippet body()}
	<div class="flex flex-col gap-4 px-(--card-spacing)">
		{@render children()}
	</div>
{/snippet}

<Card.Root
	role="region"
	aria-label={title}
	class={cn(
		'gap-4 overflow-visible text-sm',
		'max-md:rounded-none max-md:bg-transparent max-md:py-0 max-md:ring-0 max-md:[--card-spacing:0]',
		'md:gap-5 md:[--card-spacing:--spacing(6)]',
		className
	)}
>
	{#if collapsible}
		<Collapsible.Root bind:open class="flex flex-col gap-4 md:gap-5">
			<h2 class="md:hidden">
				<Collapsible.Trigger
					class="group/trigger -my-1.5 flex min-h-14 w-full items-center justify-between gap-3 rounded-md py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
				>
					<span class="flex flex-col gap-1">
						<span class="font-heading text-lg font-semibold tracking-tight">{title}</span>
						{#if description}
							<span class="text-sm font-normal text-muted-foreground">{description}</span>
						{/if}
					</span>
					<ChevronDownIcon
						class="size-5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/trigger:rotate-180"
						aria-hidden="true"
					/>
				</Collapsible.Trigger>
			</h2>
			{@render heading()}
			<Collapsible.Content forceMount class="max-md:data-[state=closed]:hidden">
				{@render body()}
			</Collapsible.Content>
		</Collapsible.Root>
	{:else}
		{@render heading()}
		{@render body()}
	{/if}
</Card.Root>
