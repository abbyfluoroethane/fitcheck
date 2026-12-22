<script lang="ts">
	// "Laundry done" for one location: a line with the count of dirty items and a button that marks
	// them all clean. The closet shows it when exactly one location is filtered and it has dirty
	// items.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import WashingMachineIcon from '@lucide/svelte/icons/washing-machine';
	import { toast } from 'svelte-sonner';
	import { itemCount } from '../../closet/filters';
	import { actionUrl, markedText } from '../../closet/select';
	import type { Location } from '../../shared/locations';
	import { cn } from '../../utils';
	import { Button } from '../ui/button';
	import { Spinner } from '../ui/spinner';

	let {
		location,
		dirty,
		class: className
	}: { location: Location; dirty: number; class?: string } = $props();

	let busy = $state(false);
</script>

<form
	method="POST"
	action={actionUrl(page.url.searchParams, 'laundry')}
	class={cn('flex flex-wrap items-center justify-between gap-x-3 gap-y-2', className)}
	use:enhance={() => {
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') {
				await update();
				toast.success(markedText(Number(result.data?.count ?? 0), 'clean'));
			} else {
				const message = result.type === 'failure' ? result.data?.error : undefined;
				toast.error(typeof message === 'string' ? message : 'Nothing changed. Try again.');
			}
			busy = false;
		};
	}}
>
	<input type="hidden" name="locationId" value={location.id} />
	<p class="min-w-0 text-sm text-muted-foreground">
		{itemCount(dirty)} in {location.name}
		{dirty === 1 ? 'is' : 'are'} dirty
	</p>
	<Button type="submit" variant="outline" class="h-11 text-sm md:h-9" disabled={busy}>
		{#if busy}<Spinner data-icon="inline-start" />{:else}<WashingMachineIcon
				data-icon="inline-start"
			/>{/if}
		Laundry done
	</Button>
</form>
