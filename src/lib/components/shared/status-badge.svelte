<script lang="ts">
	// The status of an item as a Badge. With `onPhoto`, the badge sits on a solid background, so
	// the tinted variants stay readable over a photo in light and in dark.
	import { STATUS_BADGE_VARIANT } from '../../shared/status';
	import { STATUS_LABELS, type Status } from '../../shared/types';
	import { cn } from '../../utils';
	import { Badge } from '../ui/badge';

	let {
		status,
		onPhoto = false,
		class: className
	}: { status: Status; onPhoto?: boolean; class?: string } = $props();
</script>

{#if onPhoto}
	<span class={cn('inline-flex rounded-full bg-background', className)}>
		<Badge variant={STATUS_BADGE_VARIANT[status]}>{STATUS_LABELS[status]}</Badge>
	</span>
{:else}
	<Badge variant={STATUS_BADGE_VARIANT[status]} class={className}>{STATUS_LABELS[status]}</Badge>
{/if}
