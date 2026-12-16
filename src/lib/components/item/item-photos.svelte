<script lang="ts">
	// The photos of an item: the chosen photo large, a row of thumbs, and the photo actions.
	// A click on the large photo opens the original. Add photo posts as soon as the user picks a
	// file. Remove asks first. With background removal set up, the menu removes the background of
	// a photo or puts it back.
	import { enhance, type SubmitFunction } from '$app/forms';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import ImagePlusIcon from '@lucide/svelte/icons/image-plus';
	import ScissorsIcon from '@lucide/svelte/icons/scissors';
	import Undo2Icon from '@lucide/svelte/icons/undo-2';
	import StarIcon from '@lucide/svelte/icons/star';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import { toast } from 'svelte-sonner';
	import { photoUrl, type ItemDetail } from '../../shared/types';
	import { cn } from '../../utils';
	import ItemPhoto from '../shared/item-photo.svelte';
	import * as AlertDialog from '../ui/alert-dialog';
	import { Button } from '../ui/button';
	import * as Dialog from '../ui/dialog';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import { Spinner } from '../ui/spinner';
	import { shownPhoto } from './item-view';

	let { item, canRemoveBackground = false }: { item: ItemDetail; canRemoveBackground?: boolean } =
		$props();

	let chosenId = $state<string | null>(null);
	let viewerOpen = $state(false);
	let removeOpen = $state(false);
	let uploading = $state(false);
	let removing = $state(false);
	let uploadError = $state('');
	let fileInput = $state<HTMLInputElement | null>(null);
	let uploadForm = $state<HTMLFormElement | null>(null);
	let primaryForm = $state<HTMLFormElement | null>(null);
	let cutoutForm = $state<HTMLFormElement | null>(null);
	let restoreForm = $state<HTMLFormElement | null>(null);
	let cutting = $state(false);
	/** Changes after a background change, so the browser loads the new copies. */
	let version = $state(0);

	const shown = $derived(shownPhoto(item.photos, chosenId));
	const shownIndex = $derived(shown ? item.photos.indexOf(shown) + 1 : 0);
	const failureText = (data: Record<string, unknown> | undefined, fallback: string) => {
		const issues = data?.issues as Record<string, string> | undefined;
		return issues ? (Object.values(issues)[0] ?? fallback) : fallback;
	};

	/** The enhance callback of the two background forms. */
	const backgroundSubmit = (done: string): ReturnType<SubmitFunction> => {
		cutting = true;
		return async ({ result, update }) => {
			cutting = false;
			if (result.type === 'failure') {
				toast.error(failureText(result.data, 'The background did not change. Try again.'));
				return;
			}
			if (result.type === 'success') {
				version += 1;
				toast.success(done);
			}
			await update();
		};
	};
</script>

<section class="flex flex-col gap-3" aria-label="Photos">
	{#if shown}
		<div class="relative">
			<button
				type="button"
				class="block w-full rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
				aria-label="Open the full photo"
				onclick={() => (viewerOpen = true)}
			>
				{#key `${shown.id}:${version}`}
					<ItemPhoto
						photoId={shown.id}
						category={item.category}
						variant="mcp"
						loading="eager"
						alt={item.name}
						version={version || undefined}
					/>
				{/key}
				{#if cutting}
					<span
						class="absolute inset-0 flex items-center justify-center rounded-lg bg-background/60"
						aria-live="polite"
					>
						<Spinner class="size-6" />
						<span class="sr-only">Removing the background</span>
					</span>
				{/if}
			</button>
			<div class="absolute top-2 right-2">
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="outline"
								size="icon"
								class="bg-background/90 backdrop-blur-sm"
								aria-label="Photo actions"
							>
								<EllipsisIcon />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end">
						<DropdownMenu.Item
							disabled={shown.isPrimary}
							onSelect={() => primaryForm?.requestSubmit()}
						>
							<StarIcon />
							{shown.isPrimary ? 'Primary photo' : 'Make primary'}
						</DropdownMenu.Item>
						{#if canRemoveBackground && !shown.hasCutout}
							<DropdownMenu.Item disabled={cutting} onSelect={() => cutoutForm?.requestSubmit()}>
								<ScissorsIcon />
								Remove background
							</DropdownMenu.Item>
						{/if}
						{#if shown.hasCutout}
							<DropdownMenu.Item disabled={cutting} onSelect={() => restoreForm?.requestSubmit()}>
								<Undo2Icon />
								Put background back
							</DropdownMenu.Item>
							{#if canRemoveBackground}
								<DropdownMenu.Item disabled={cutting} onSelect={() => cutoutForm?.requestSubmit()}>
									<ScissorsIcon />
									Remove background again
								</DropdownMenu.Item>
							{/if}
						{/if}
						<DropdownMenu.Item variant="destructive" onSelect={() => (removeOpen = true)}>
							<Trash2Icon />
							Remove
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
			{#if item.photos.length > 1}
				<span
					class="pointer-events-none absolute bottom-2 left-2 rounded-md bg-background/90 px-1.5 py-0.5 text-xs tabular-nums backdrop-blur-sm"
				>
					{shownIndex} of {item.photos.length}
				</span>
			{/if}
		</div>
	{:else}
		<ItemPhoto photoId={null} category={item.category} />
	{/if}

	<div class="flex flex-wrap items-center gap-2">
		{#each item.photos as photo (photo.id)}
			<button
				type="button"
				class={cn(
					'w-14 shrink-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:w-16',
					photo.id === shown?.id && 'ring-2 ring-primary'
				)}
				aria-label={photo.isPrimary ? 'Show the primary photo' : 'Show this photo'}
				aria-pressed={photo.id === shown?.id}
				onclick={() => (chosenId = photo.id)}
			>
				<ItemPhoto
					photoId={photo.id}
					category={item.category}
					version={photo.id === shown?.id ? version || undefined : undefined}
				/>
			</button>
		{/each}
		<Button
			variant={item.photos.length === 0 ? 'default' : 'outline'}
			disabled={uploading}
			onclick={() => fileInput?.click()}
		>
			{#if uploading}<Spinner />{:else}<ImagePlusIcon />{/if}
			{uploading ? 'Uploading' : 'Add photo'}
		</Button>
	</div>
	{#if uploadError}
		<p role="alert" class="text-sm text-destructive">{uploadError}</p>
	{/if}

	<form
		bind:this={uploadForm}
		method="POST"
		action="?/addPhoto"
		enctype="multipart/form-data"
		class="hidden"
		use:enhance={() => {
			uploading = true;
			uploadError = '';
			return async ({ result, update }) => {
				uploading = false;
				if (fileInput) fileInput.value = '';
				if (result.type === 'failure') {
					uploadError = failureText(result.data, 'The photo did not upload. Try again.');
					return;
				}
				if (result.type === 'success') {
					chosenId = null;
					toast.success('Photo added');
				}
				await update();
			};
		}}
	>
		<input
			bind:this={fileInput}
			type="file"
			name="photo"
			accept="image/*"
			tabindex="-1"
			aria-label="Photo file"
			onchange={() => {
				if (fileInput?.files?.length) uploadForm?.requestSubmit();
			}}
		/>
	</form>

	{#if shown}
		<form
			bind:this={primaryForm}
			method="POST"
			action="?/setPrimary"
			class="hidden"
			use:enhance={() =>
				async ({ result, update }) => {
					if (result.type === 'failure') {
						toast.error(failureText(result.data, 'The photo did not change. Reload the page.'));
						return;
					}
					if (result.type === 'success') toast.success('Primary photo set');
					await update();
				}}
		>
			<input type="hidden" name="photoId" value={shown.id} />
		</form>

		<form
			bind:this={cutoutForm}
			method="POST"
			action="?/removeBackground"
			class="hidden"
			use:enhance={() => backgroundSubmit('Background removed')}
		>
			<input type="hidden" name="photoId" value={shown.id} />
		</form>
		<form
			bind:this={restoreForm}
			method="POST"
			action="?/restoreBackground"
			class="hidden"
			use:enhance={() => backgroundSubmit('Background back')}
		>
			<input type="hidden" name="photoId" value={shown.id} />
		</form>

		<Dialog.Root bind:open={viewerOpen}>
			<Dialog.Content class="gap-3 p-3 sm:max-w-3xl">
				<Dialog.Header class="pe-10">
					<Dialog.Title>{item.name}</Dialog.Title>
					<Dialog.Description class="sr-only">The full photo</Dialog.Description>
				</Dialog.Header>
				<img
					src={photoUrl(shown.id, 'original')}
					alt={item.name}
					class="max-h-[80svh] w-full rounded-lg object-contain"
				/>
			</Dialog.Content>
		</Dialog.Root>

		<AlertDialog.Root bind:open={removeOpen}>
			<AlertDialog.Content>
				<form
					method="POST"
					action="?/removePhoto"
					class="contents"
					use:enhance={() => {
						removing = true;
						return async ({ result, update }) => {
							removing = false;
							removeOpen = false;
							if (result.type === 'failure') {
								toast.error(failureText(result.data, 'The photo is not removed. Try again.'));
								return;
							}
							if (result.type === 'success') {
								chosenId = null;
								toast.success('Photo removed');
							}
							await update();
						};
					}}
				>
					<AlertDialog.Header>
						<AlertDialog.Title>Remove this photo?</AlertDialog.Title>
						<AlertDialog.Description>
							This deletes the photo file. You cannot undo this.
						</AlertDialog.Description>
					</AlertDialog.Header>
					<img
						src={photoUrl(shown.id, 'thumb')}
						alt={item.name}
						class="aspect-3/4 w-24 rounded-lg border object-cover"
					/>
					<input type="hidden" name="photoId" value={shown.id} />
					<input type="hidden" name="confirmed" value="1" />
					<AlertDialog.Footer>
						<AlertDialog.Cancel type="button" disabled={removing}>Keep it</AlertDialog.Cancel>
						<AlertDialog.Action type="submit" variant="destructive" disabled={removing}>
							{#if removing}<Spinner />{/if}
							Remove photo
						</AlertDialog.Action>
					</AlertDialog.Footer>
				</form>
			</AlertDialog.Content>
		</AlertDialog.Root>
	{/if}
</section>
