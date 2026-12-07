<script lang="ts">
	// The grid screen. Work package D owns this file. This placeholder shows that fluorokit
	// and the shadcn components work together.
	import Pivot from 'fluorokit/svelte/Pivot.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { CATEGORIES, CATEGORY_LABELS, type Category } from '#lib/shared/types.ts';

	let category = $state<Category>('tops');
</script>

<main class="fk-enter-children p-4">
	<h1 class="fk-title">fitcheck</h1>
	<Pivot items={CATEGORIES} bind:value={category} size="subpivot" />
	{#key category}
		<section class="fk-enter py-4">
			<p>{CATEGORY_LABELS[category]}: not implemented</p>
		</section>
	{/key}
	<Button href="/add">Add item</Button>
</main>
