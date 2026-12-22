<script lang="ts">
	// A button that marks dirty items clean: every dirty item ("Laundry done"), or with `location`
	// only the dirty items of that location. It posts to the `done` action of the laundry screen
	// and shows a toast, like "Marked 4 items clean".
	import { enhance } from '$app/forms';
	import WashingMachineIcon from '@lucide/svelte/icons/washing-machine';
	import { toast } from 'svelte-sonner';
	import { markedText } from '../../closet/select';
	import type { Location } from '../../shared/locations';
	import { cn } from '../../utils';
	import { Button } from '../ui/button';
	import { Spinner } from '../ui/spinner';

	let {
		location = null,
		class: className
	}: {
		/** Marks only the items of this location. Null: every location. */
		location?: Pick<Location, 'id' | 'name'> | null;
		class?: string;
	} = $props();

	let busy = $state(false);
</script>

<form
	method="POST"
	action="?/done"
	class={cn('contents', className)}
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
	{#if location}
		<input type="hidden" name="locationId" value={location.id} />
		<Button
			type="submit"
			variant="ghost"
			aria-label="Mark every item in {location.name} clean"
			class="-my-2 -me-2 h-11 px-2 text-sm text-muted-foreground md:h-8"
			disabled={busy}
		>
			{#if busy}<Spinner data-icon="inline-start" />{/if}
			Mark clean
		</Button>
	{:else}
		<Button type="submit" class="h-11 text-sm md:h-8" disabled={busy}>
			{#if busy}<Spinner data-icon="inline-start" />{:else}<WashingMachineIcon
					data-icon="inline-start"
				/>{/if}
			Laundry done
		</Button>
	{/if}
</form>
