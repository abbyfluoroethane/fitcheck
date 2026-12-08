<script lang="ts">
	// The app mark: the icon in a rounded square.
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import { cn } from '../../utils';

	let { class: className }: { class?: string } = $props();
</script>

<div
	data-slot="brand"
	class={cn(
		'flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground',
		className
	)}
>
	<ShirtIcon class="size-4" aria-hidden="true" />
</div>
