<script lang="ts">
	// The icon of a category. Lucide has no icon for trousers, a dress, a coat or underwear, so
	// this file draws those four in the Lucide style: 24 px box, 2 px stroke, round caps and joins.
	import FootprintsIcon from '@lucide/svelte/icons/footprints';
	import HandbagIcon from '@lucide/svelte/icons/handbag';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import type { Category } from '../../shared/types';
	import { cn } from '../../utils';

	let { category, class: className }: { category: Category; class?: string } = $props();

	const PATHS: Partial<Record<Category, string[]>> = {
		bottoms: ['M6 3h12l1.5 18h-5L12 9l-2.5 12h-5z', 'M6 7h12'],
		dresses_skirts: ['M9 3v3l-1 4 -4 11h16l-4-11-1-4V3', 'M8 10h8', 'M9 6c1 1 5 1 6 0'],
		underwear: ['M3 7h18v3c-4 .5-7 3.5-8 9h-2c-1-5.5-4-8.5-8-9z', 'M3 10h18'],
		outerwear: [
			'M9 3 5 5 3 11v9h3',
			'M15 3l4 2 2 6v9h-3',
			'M6 9v12h12V9',
			'M9 3l3 4 3-4',
			'M12 7v14'
		]
	};
	const paths = $derived(PATHS[category]);
</script>

{#if paths}
	<svg
		xmlns="http://www.w3.org/2000/svg"
		width="24"
		height="24"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		class={cn('size-4', className)}
		aria-hidden="true"
	>
		{#each paths as d (d)}
			<path {d} />
		{/each}
	</svg>
{:else if category === 'tops'}
	<ShirtIcon class={cn('size-4', className)} aria-hidden="true" />
{:else if category === 'shoes'}
	<FootprintsIcon class={cn('size-4', className)} aria-hidden="true" />
{:else if category === 'sleep_lounge'}
	<MoonIcon class={cn('size-4', className)} aria-hidden="true" />
{:else}
	<HandbagIcon class={cn('size-4', className)} aria-hidden="true" />
{/if}
