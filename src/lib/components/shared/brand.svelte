<script lang="ts">
	// The app mark: the hanger of the app icon (src/lib/assets/favicon.svg) on a lilac tile, and
	// with `wordmark` the lowercase name next to it. The tile is chart-1, the lilac of the theme in
	// light and in dark. The hanger is ink in both modes.
	import { cn } from '../../utils';

	let {
		wordmark = false,
		size = 'md',
		class: className
	}: {
		/** Shows "fitcheck" next to the mark. */
		wordmark?: boolean;
		/** 'md' for the sidebar and the header. 'lg' over a centered page. */
		size?: 'md' | 'lg';
		class?: string;
	} = $props();
</script>

{#snippet mark(extra?: string)}
	<span
		data-slot="brand"
		class={cn(
			'flex aspect-square shrink-0 items-center justify-center rounded-lg bg-chart-1 text-foreground dark:text-primary-foreground',
			size === 'lg' ? 'size-10' : 'size-8',
			extra
		)}
	>
		<svg viewBox="0 0 512 512" class="size-full!" aria-hidden="true">
			<g
				transform="translate(256 256) scale(1.05) translate(-256 -199)"
				fill="none"
				stroke="currentColor"
				stroke-width="34"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path
					d="M256 178 V160 C256 136 292 130 292 98 C292 72 272 58 252 58 C230 58 216 74 216 94"
				/>
				<path d="M256 178 L92 292 C70 308 82 340 110 340 H402 C430 340 442 308 420 292 Z" />
			</g>
		</svg>
	</span>
{/snippet}

{#if wordmark}
	<span
		data-slot="brand-lockup"
		class={cn(
			size === 'lg' ? 'inline-flex items-center gap-3' : 'inline-flex items-center gap-2',
			className
		)}
	>
		{@render mark()}
		<span
			class={cn(
				'font-heading leading-none font-semibold tracking-tight',
				size === 'lg' ? 'text-3xl' : 'text-lg'
			)}
		>
			fitcheck
		</span>
	</span>
{:else}
	{@render mark(className)}
{/if}
