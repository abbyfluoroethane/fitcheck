<script lang="ts">
	// The eight categories as photo tiles: the newest photo of the category as a cover, the name
	// and the count. Each one links to the closet of that category. A category with no photo
	// shows its icon.
	import type { OverviewCategory } from '../../overview/load';
	import { photoUrl } from '../../shared/types';
	import { cn } from '../../utils';
	import CategoryIcon from '../shared/category-icon.svelte';

	let { categories }: { categories: OverviewCategory[] } = $props();
</script>

<ul class="grid grid-cols-4 gap-x-2 gap-y-4 sm:gap-x-3 lg:grid-cols-8">
	{#each categories as category (category.category)}
		<li class="min-w-0">
			<a
				href={category.href}
				class="group/tile grid gap-1.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
			>
				<span
					class={cn(
						'flex aspect-square items-center justify-center overflow-hidden rounded-lg border bg-photo-tile text-muted-foreground',
						!category.coverPhotoId && 'border-dashed border-muted-foreground/35'
					)}
				>
					{#if category.coverPhotoId}
						<img
							src={photoUrl(category.coverPhotoId, 'sm')}
							alt=""
							loading="lazy"
							class="size-full object-contain transition-[filter] group-hover/tile:brightness-95"
						/>
					{:else}
						<CategoryIcon category={category.category} class="size-5 opacity-70" />
					{/if}
				</span>
				<span class="grid px-0.5">
					<span
						class="line-clamp-2 text-xs leading-tight font-medium underline-offset-2 group-hover/tile:underline sm:text-sm"
					>
						{category.label}
					</span>
					<span class="text-xs text-muted-foreground tabular-nums">{category.count}</span>
				</span>
			</a>
		</li>
	{/each}
</ul>
