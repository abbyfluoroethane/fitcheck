<script lang="ts">
	// A thin bar at the top of the window while a navigation loads. It shows only after 150 ms,
	// so a fast navigation shows nothing. With reduced motion the bar does not grow.
	import { navigating } from '$app/state';
	import { cn } from '../../utils';

	const DELAY_MS = 150;

	let phase = $state<'idle' | 'start' | 'grow' | 'done'>('idle');

	$effect(() => {
		if (navigating.to) {
			const timer = setTimeout(() => {
				phase = 'start';
				// Two frames, so the bar paints at 0 before it grows.
				requestAnimationFrame(() => requestAnimationFrame(() => (phase = 'grow')));
			}, DELAY_MS);
			return () => clearTimeout(timer);
		}
		if (phase === 'idle') return;
		phase = 'done';
		const timer = setTimeout(() => (phase = 'idle'), 300);
		return () => clearTimeout(timer);
	});
</script>

{#if phase !== 'idle'}
	<div
		role="progressbar"
		aria-label="Loading the page"
		class="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-100 h-0.5"
	>
		<div
			class={cn(
				'h-full bg-ring transition-[width,opacity] ease-out motion-reduce:transition-none',
				phase === 'start' && 'w-0',
				phase === 'grow' && 'w-4/5 duration-[8000ms]',
				phase === 'done' && 'w-full opacity-0 duration-300'
			)}
		></div>
	</div>
{/if}
