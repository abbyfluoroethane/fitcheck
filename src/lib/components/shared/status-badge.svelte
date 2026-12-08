<script lang="ts">
	// The status of an item as a Badge.
	import { STATUS_BADGE_VARIANT } from '../../shared/status';
	import { STATUS_LABELS, type Status } from '../../shared/types';
	import { Badge } from '../ui/badge';

	let { status, class: className }: { status: Status; class?: string } = $props();
</script>

<Badge variant={STATUS_BADGE_VARIANT[status]} class={className}>{STATUS_LABELS[status]}</Badge>
