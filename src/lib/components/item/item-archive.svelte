<script lang="ts">
	// The "⋯" menu of the item screen header, with Archive item in it. Archive asks first.
	import { enhance } from '$app/forms';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import { toast } from 'svelte-sonner';
	import * as AlertDialog from '../ui/alert-dialog';
	import { Button } from '../ui/button';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import { Spinner } from '../ui/spinner';

	let { name }: { name: string } = $props();

	let open = $state(false);
	let busy = $state(false);
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<Button {...props} variant="outline" class="size-11 md:size-9" aria-label="More actions">
				<EllipsisIcon />
			</Button>
		{/snippet}
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="min-w-48">
		<DropdownMenu.Item onSelect={() => (open = true)}>
			<ArchiveIcon />
			Archive item
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>

<AlertDialog.Root bind:open>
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
