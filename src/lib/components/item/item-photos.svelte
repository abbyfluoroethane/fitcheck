<script lang="ts">
	// The photos of an item: the photos whole, in a swipe track with dots on a phone and a strip of
	// thumbnails from sm:, and the photo actions. A click on a photo opens the full-bleed viewer. Add photo posts as soon as the user picks a
	// file. Remove asks first. With background removal set up, the menu removes the background of
	// a photo or puts it back.
	import { enhance, type SubmitFunction } from '$app/forms';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import ImagePlusIcon from '@lucide/svelte/icons/image-plus';
	import ScissorsIcon from '@lucide/svelte/icons/scissors';
	import Undo2Icon from '@lucide/svelte/icons/undo-2';
	import StarIcon from '@lucide/svelte/icons/star';
	import Trash2Icon from '@lucide/svelte/icons/trash-2';
	import XIcon from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';
	import { photoUrl, type ItemDetail } from '../../shared/types';
	import { cn } from '../../utils';
	import CategoryIcon from '../shared/category-icon.svelte';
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
	/** The viewer shows the uploaded photo in place of the studio image. Resets on open. */
	let showOriginal = $state(false);
	$effect(() => {
		if (viewerOpen) showOriginal = false;
	});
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
	let dragging = $state(false);
	let track = $state<HTMLDivElement | null>(null);
	/** Changes after a background change, so the browser loads the new copies. */
	let version = $state(0);

	const shown = $derived(shownPhoto(item.photos, chosenId));
	const shownIndex = $derived(shown ? item.photos.indexOf(shown) : -1);

	/** The slide that the track shows now. */
	const trackIndex = () =>
		track && track.clientWidth > 0 ? Math.round(track.scrollLeft / track.clientWidth) : 0;

	/** A swipe picks the photo, so the menu acts on the one in view. */
	function onTrackScroll() {
		const photo = item.photos[trackIndex()];
		if (photo && photo.id !== shown?.id) chosenId = photo.id;
	}

	// A thumbnail click, an upload or a removal moves the track to the shown photo.
	$effect(() => {
		const index = shownIndex;
		if (!track || index < 0 || trackIndex() === index) return;
		track.scrollTo({ left: index * track.clientWidth, behavior: 'smooth' });
	});

	/** A file dropped on the empty photo box or the add tile uploads at once. */
	function dropFile(event: DragEvent) {
		event.preventDefault();
		dragging = false;
		const files = event.dataTransfer?.files;
		if (!fileInput || !files?.length || uploading) return;
		fileInput.files = files;
		uploadForm?.requestSubmit();
	}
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

{#snippet primaryBadge(className: string)}
	<span
		class={cn(
			'pointer-events-none absolute flex items-center justify-center rounded-full bg-background/80 text-foreground backdrop-blur-sm [&_svg]:size-3.5',
			className
		)}
		title="Primary photo"
	>
		<StarIcon class="fill-current" aria-hidden="true" />
		<span class="sr-only">Primary photo</span>
	</span>
{/snippet}

<section class="flex flex-col gap-3" aria-label="Photos">
	{#if shown}
		<div class="relative">
			<!-- One track of slides: swipe on a phone, the thumbnails scroll it from sm:. -->
			<div
				bind:this={track}
				class="flex snap-x snap-mandatory [scrollbar-width:none] overflow-x-auto overscroll-x-contain rounded-lg [&::-webkit-scrollbar]:hidden"
				onscroll={onTrackScroll}
			>
				{#each item.photos as photo, index (photo.id)}
					<button
						type="button"
						class="relative block w-full shrink-0 snap-center rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
						aria-label={item.photos.length > 1
							? `Open photo ${index + 1} of ${item.photos.length}`
							: 'Open the full photo'}
						onclick={() => {
							chosenId = photo.id;
							viewerOpen = true;
						}}
					>
						<span
							class="flex aspect-3/4 max-h-[60svh] w-full items-center justify-center overflow-hidden rounded-lg border bg-photo-tile lg:max-h-none"
						>
							{#key `${photo.id}:${photo.id === shown.id ? version : 0}`}
								{@const query = photo.id === shown.id && version ? `?v=${version}` : ''}
								<img
									src={photoUrl(photo.id, 'md') + query}
									srcset={`${photoUrl(photo.id, 'md') + query} 720w, ${photoUrl(photo.id, 'lg') + query} 1600w`}
									sizes="(min-width: 1024px) 480px, 100vw"
									alt={item.name}
									loading={index === 0 ? 'eager' : 'lazy'}
									class="size-full object-contain"
								/>
							{/key}
						</span>
						{#if photo.isPrimary && item.photos.length > 1}
							{@render primaryBadge('top-2 left-2 size-7')}
						{/if}
						{#if cutting && photo.id === shown.id}
							<span
								class="absolute inset-0 flex items-center justify-center rounded-lg bg-background/60"
								aria-live="polite"
							>
								<Spinner class="size-6" />
								<span class="sr-only">Removing the background</span>
							</span>
						{/if}
					</button>
				{/each}
			</div>
			<div class="absolute top-2 right-2">
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button
								{...props}
								variant="outline"
								class="size-11 bg-background/80 backdrop-blur-sm md:size-9 dark:bg-background/80"
								aria-label="Photo actions"
							>
								<EllipsisIcon />
							</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end" class="min-w-48">
						{#if !shown.isPrimary}
							<DropdownMenu.Item onSelect={() => primaryForm?.requestSubmit()}>
								<StarIcon />
								Make primary
							</DropdownMenu.Item>
						{/if}
						<DropdownMenu.Item disabled={uploading} onSelect={() => fileInput?.click()}>
							<ImagePlusIcon />
							Add photo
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
						<DropdownMenu.Separator />
						<DropdownMenu.Item variant="destructive" onSelect={() => (removeOpen = true)}>
							<Trash2Icon />
							Remove photo
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
		</div>

		{#if item.photos.length > 1}
			<!-- Phone: dots under the swipe track. -->
			<div class="flex items-center justify-center gap-1.5 sm:hidden" aria-hidden="true">
				{#each item.photos as photo (photo.id)}
					<span
						class={cn(
							'size-1.5 rounded-full bg-foreground/25 transition-all',
							photo.id === shown.id && 'w-4 bg-foreground/70'
						)}
					></span>
				{/each}
			</div>
			<!-- From sm: a strip of thumbnails, with the add tile at the end. -->
			<div class="hidden flex-wrap items-start gap-2 sm:flex">
				{#each item.photos as photo (photo.id)}
					<button
						type="button"
						class={cn(
							'relative w-16 shrink-0 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
							photo.id === shown.id && 'ring-2 ring-ring ring-offset-2 ring-offset-background'
						)}
						aria-label={photo.isPrimary ? 'Show the primary photo' : 'Show this photo'}
						aria-pressed={photo.id === shown.id}
						onclick={() => (chosenId = photo.id)}
					>
						<ItemPhoto
							photoId={photo.id}
							category={item.category}
							version={photo.id === shown.id ? version || undefined : undefined}
						/>
						{#if photo.isPrimary}
							{@render primaryBadge('top-1 left-1 size-5 [&_svg]:size-3')}
						{/if}
					</button>
				{/each}
				<button
					type="button"
					class="flex aspect-3/4 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-muted-foreground transition-colors outline-none hover:border-ring hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
					disabled={uploading}
					aria-label="Add photo"
					ondragover={(event) => event.preventDefault()}
					ondrop={dropFile}
					onclick={() => fileInput?.click()}
				>
					{#if uploading}<Spinner />{:else}<ImagePlusIcon class="size-5" />{/if}
					<span class="text-[0.625rem] leading-none">{uploading ? 'Adding' : 'Add'}</span>
				</button>
			</div>
		{/if}

		<!-- One photo, or a phone: Add photo is a button under the photo. -->
		<div class={cn('flex justify-center', item.photos.length > 1 && 'sm:hidden')}>
			<Button
				variant="outline"
				class="h-11 px-3 text-sm md:h-9"
				disabled={uploading}
				onclick={() => fileInput?.click()}
			>
				{#if uploading}<Spinner />{:else}<ImagePlusIcon />{/if}
				{uploading ? 'Uploading' : 'Add photo'}
			</Button>
		</div>
	{:else}
		<div
			role="group"
			aria-label="No photo yet"
			class={cn(
				'flex aspect-3/2 max-h-80 w-full flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed bg-muted/40 p-4 text-center transition-colors lg:aspect-4/3',
				dragging && 'border-ring bg-accent'
			)}
			ondragover={(event) => {
				event.preventDefault();
				dragging = true;
			}}
			ondragleave={() => (dragging = false)}
			ondrop={dropFile}
		>
			<CategoryIcon category={item.category} class="size-8 text-muted-foreground opacity-70" />
			<p class="text-sm text-muted-foreground">No photo yet. Drop one here or</p>
			<Button
				class="h-11 px-4 text-sm md:h-9"
				disabled={uploading}
				onclick={() => fileInput?.click()}
			>
				{#if uploading}<Spinner />{:else}<ImagePlusIcon />{/if}
				{uploading ? 'Uploading' : 'Add photo'}
			</Button>
		</div>
	{/if}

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
			<!-- Full-bleed and always dark, so the photo is bigger than on the page. -->
			<Dialog.Content
				showCloseButton={false}
				class="dark flex h-svh w-screen max-w-none flex-col gap-0 rounded-none bg-background p-0 text-foreground ring-0 sm:max-w-none"
			>
				<Dialog.Header
					class="flex shrink-0 flex-row items-center justify-between gap-2 py-1 ps-4 pe-1"
				>
					<Dialog.Title class="truncate text-sm">{item.name}</Dialog.Title>
					<Dialog.Description class="sr-only">The full photo</Dialog.Description>
					<Dialog.Close>
						{#snippet child({ props })}
							<Button {...props} variant="ghost" class="size-11 md:size-9" aria-label="Close">
								<XIcon />
							</Button>
						{/snippet}
					</Dialog.Close>
				</Dialog.Header>
				<div class="flex min-h-0 flex-1 items-center justify-center px-2 pb-2">
					{#if showOriginal}
						<img
							src={photoUrl(shown.id, 'original')}
							alt={`${item.name}, original photo`}
							class="max-h-full max-w-full rounded-lg object-contain"
						/>
					{:else}
						<img
							src={photoUrl(shown.id, 'lg') + (version ? `?v=${version}` : '')}
							alt={item.name}
							class="max-h-full max-w-full rounded-lg bg-photo-tile object-contain"
						/>
					{/if}
				</div>
				<div class="flex shrink-0 justify-center pb-[max(env(safe-area-inset-bottom),0.75rem)]">
					<Button
						variant="ghost"
						class="h-11 md:h-9"
						aria-pressed={showOriginal}
						onclick={() => (showOriginal = !showOriginal)}
					>
						{showOriginal ? 'Show the cleaned photo' : 'Show original'}
					</Button>
				</div>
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
						src={photoUrl(shown.id, 'sm')}
						alt={item.name}
						class="aspect-3/4 w-24 rounded-lg border bg-photo-tile object-contain"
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
