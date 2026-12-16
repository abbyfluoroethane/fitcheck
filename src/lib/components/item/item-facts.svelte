<script lang="ts">
	// The read view of the details of an item: the set fields in two labelled groups, then one
	// muted line with the fields that are not set and a link to fill them in. Tags link to the
	// closet filtered by the tag.
	import { closetUrl } from '../../closet/filters';
	import { COLOR_SWATCHES, isColor } from '../../shared/colors';
	import type { Item } from '../../shared/types';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import { itemFacts } from './item-view';

	let { item, onEdit }: { item: Item; onEdit?: () => void } = $props();

	const view = $derived(itemFacts(item));
</script>

<div class="flex flex-col gap-6">
	{#if view.groups.length > 0}
		<div class="grid gap-6 sm:grid-cols-2 sm:gap-x-8">
			{#each view.groups as group (group.label)}
				<section class="flex min-w-0 flex-col gap-3" aria-label={group.label}>
					<h3 class="text-xs font-medium tracking-wide text-muted-foreground uppercase">
						{group.label}
					</h3>
					<dl class="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-4 gap-y-2.5 text-sm">
						{#each group.facts as fact (fact.key)}
							<dt class="text-muted-foreground">{fact.label}</dt>
							<dd class="min-w-0 break-words">
								{#if fact.key === 'tags'}
									<ul class="flex flex-wrap gap-1.5">
										{#each item.tags as tag (tag)}
											<li>
												<Badge href={closetUrl({ tag })} variant="secondary">{tag}</Badge>
											</li>
										{/each}
									</ul>
								{:else if fact.color !== undefined}
									<span class="inline-flex items-center gap-2">
										<span
											class="size-3.5 shrink-0 rounded-full border border-foreground/30"
											style:background={isColor(fact.color)
												? COLOR_SWATCHES[fact.color]
												: undefined}
											aria-hidden="true"
										></span>
										{fact.value}
									</span>
								{:else}
									<span class={fact.key === 'notes' ? 'whitespace-pre-line' : undefined}>
										{fact.value}
									</span>
								{/if}
							</dd>
						{/each}
					</dl>
				</section>
			{/each}
		</div>
	{/if}

	{#if view.notSet.length > 0}
		<p class="flex flex-wrap items-center gap-x-1 text-xs text-muted-foreground">
			<span>Not set: {view.notSet.join(', ')}.</span>
			{#if onEdit}
				<Button
					variant="link"
					size="sm"
					class="h-11 px-1 text-xs md:h-6"
					aria-label="Edit the details that are not set"
					onclick={() => onEdit?.()}
				>
					Edit
				</Button>
			{/if}
		</p>
	{/if}
</div>
