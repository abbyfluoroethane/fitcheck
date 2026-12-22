<script lang="ts">
	// The wear state of an item as a Badge: worn or dirty. Clean shows nothing. With `onPhoto`, the
	// badge sits on a solid background, so it stays readable over a photo in light and in dark.
	import { WEAR_BADGE_VARIANT, WEAR_LABELS, type Wear } from '../../shared/wear';
	import { cn } from '../../utils';
	import { Badge } from '../ui/badge';

	let {
		wear,
		label,
		onPhoto = false,
		class: className
	}: {
		wear: Wear;
		/** The text. Default: the label of the state. A group card counts, as in "2 dirty". */
		label?: string;
		onPhoto?: boolean;
		class?: string;
	} = $props();
</script>

{#if wear !== 'clean'}
	{#if onPhoto}
		<span class={cn('inline-flex rounded-full bg-background', className)}>
			<Badge variant={WEAR_BADGE_VARIANT[wear]}>{label ?? WEAR_LABELS[wear]}</Badge>
		</span>
	{:else}
		<Badge variant={WEAR_BADGE_VARIANT[wear]} class={className}>{label ?? WEAR_LABELS[wear]}</Badge>
	{/if}
{/if}
