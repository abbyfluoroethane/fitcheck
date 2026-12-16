<script lang="ts">
	// The quiet archive button at the end of the item screen. It asks first.
	import { enhance } from '$app/forms';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import { toast } from 'svelte-sonner';
	import * as AlertDialog from '../ui/alert-dialog';
	import { Button } from '../ui/button';
	import { Spinner } from '../ui/spinner';

	let { name }: { name: string } = $props();

	let open = $state(false);
	let busy = $state(false);
</script>

<AlertDialog.Root bind:open>
	<AlertDialog.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="ghost" class="self-start text-muted-foreground">
				<ArchiveIcon />
				Archive item
			</Button>
		{/snippet}
	</AlertDialog.Trigger>
	<AlertDialog.Content>
		<form
			method="POST"
			action="?/archive"
			class="contents"
			use:enhance={() => {
				busy = true;
				return async ({ result, update }) => {
					busy = false;
					open = false;
					if (result.type === 'success') toast.success(`Archived ${name}`);
					await update();
				};
			}}
		>
			<AlertDialog.Header>
				<AlertDialog.Title>Archive this item?</AlertDialog.Title>
				<AlertDialog.Description>
					It leaves the closet and the counts. You can unarchive it later.
				</AlertDialog.Description>
			</AlertDialog.Header>
			<AlertDialog.Footer>
				<AlertDialog.Cancel type="button" disabled={busy}>Cancel</AlertDialog.Cancel>
				<AlertDialog.Action type="submit" disabled={busy}>
					{#if busy}<Spinner />{/if}
					Archive
				</AlertDialog.Action>
			</AlertDialog.Footer>
		</form>
	</AlertDialog.Content>
</AlertDialog.Root>
