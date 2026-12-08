<script lang="ts">
	// The status quick switch of the item screen. A change posts only the status to the save
	// action and shows a toast. It does not touch the edit form.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { STATUS_LABELS, type Status } from '../../shared/types';
	import StatusToggle from '../shared/status-toggle.svelte';

	let { status }: { status: Status } = $props();

	// The toggle shows the picked status at once. A new load sets it again.
	let value = $derived<Status>(status);
	let formRef = $state<HTMLFormElement | null>(null);
</script>

<form
	bind:this={formRef}
	method="POST"
	action="?/save"
	use:enhance={() => {
		const picked = value;
		return async ({ result }) => {
			if (result.type === 'success') {
				toast.success(`Status set to ${STATUS_LABELS[picked]}`);
				// Reload the data, but leave the forms alone: no update(), so no form reset.
				await invalidateAll();
				return;
			}
			value = status;
			toast.error('The status did not change. Try again.');
		};
	}}
>
	<StatusToggle
		bind:value
		name="status"
		onValueChange={() => tick().then(() => formRef?.requestSubmit())}
	/>
</form>
