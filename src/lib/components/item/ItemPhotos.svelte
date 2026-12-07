<script lang="ts">
	import { resolve } from '$app/paths';
	// The photos of an item: the primary photo large, the others as thumbs, and the photo actions.
	import { enhance } from '$app/forms';
	import { photoUrl, type ItemDetail } from '#lib/shared/types.ts';
	import { primaryButtonClass, quietButtonClass, dangerButtonClass } from './styles.ts';

	interface Props {
		item: ItemDetail;
		confirmRemove: string | null;
		issues?: Record<string, string>;
	}
	let { item, confirmRemove, issues = {} }: Props = $props();

	const itemPath = $derived(resolve('/items/[id]', { id: item.id }));
	const keepHref = $derived(itemPath);
	let uploading = $state(false);
	const primary = $derived(item.photos.find((photo) => photo.isPrimary) ?? null);
	const others = $derived(item.photos.filter((photo) => !photo.isPrimary));
	const buttonSmall = 'min-h-11 px-3 text-base';
</script>

<section class="flex flex-col gap-3" aria-labelledby="photos-heading">
	<h2 class="fk-heading" id="photos-heading">photos</h2>

	{#if primary}
		<img
			src={photoUrl(primary.id, 'mcp')}
			alt={item.name}
			class="max-h-[28rem] w-full bg-card object-contain"
		/>
	{:else}
		<p class="fk-muted border border-dashed border-input p-6 text-center">No photo yet.</p>
	{/if}

	{#if issues.photoId}<p class="fk-small text-destructive" role="alert">{issues.photoId}</p>{/if}

	{#if others.length > 0}
		<ul class="grid grid-cols-2 gap-3">
			{#each others as photo (photo.id)}
				<li class="flex flex-col gap-2">
					<img
						src={photoUrl(photo.id, 'thumb')}
						alt="Extra view of {item.name}"
						class="aspect-square w-full bg-card object-cover"
					/>
					<form method="POST" action="?/setPrimary" use:enhance>
						<input type="hidden" name="photoId" value={photo.id} />
						<button type="submit" class="{quietButtonClass} {buttonSmall} w-full">
							Make primary
						</button>
					</form>
					<a
						href="{itemPath}?confirmRemove={photo.id}#remove"
						data-sveltekit-noscroll
						class="{quietButtonClass} {buttonSmall} w-full"
					>
						Remove
					</a>
				</li>
			{/each}
		</ul>
	{/if}

	{#if primary}
		<a
			href="{itemPath}?confirmRemove={primary.id}#remove"
			data-sveltekit-noscroll
			class="{quietButtonClass} {buttonSmall} self-start"
		>
			Remove primary photo
		</a>
	{/if}

	{#if confirmRemove}
		<form
			id="remove"
			method="POST"
			action="?/removePhoto"
			class="flex flex-col gap-3 border border-destructive p-3"
			use:enhance
		>
			<p class="text-base" role="alert">Remove this photo? You cannot undo this.</p>
			<img src={photoUrl(confirmRemove, 'thumb')} alt="To remove" class="size-24 object-cover" />
			<input type="hidden" name="photoId" value={confirmRemove} />
			<input type="hidden" name="confirmed" value="1" />
			<div class="flex gap-3">
				<button type="submit" class="{dangerButtonClass} flex-1">Remove photo</button>
				<a href={keepHref} class="{quietButtonClass} flex-1" data-sveltekit-noscroll>Keep it</a>
			</div>
		</form>
	{/if}

	<form
		method="POST"
		action="?/addPhoto"
		enctype="multipart/form-data"
		class="flex flex-col gap-3 border border-input bg-card p-3"
		use:enhance={() => {
			uploading = true;
			return async ({ update }) => {
				await update();
				uploading = false;
			};
		}}
	>
		<label for="add-photo" class="fk-label">Add a photo</label>
		<input
			id="add-photo"
			type="file"
			name="photo"
			accept="image/*"
			class="min-h-12 w-full text-base"
		/>
		<label class="flex min-h-11 items-center gap-3 text-base">
			<input type="checkbox" name="makePrimary" class="size-6" />
			Make it the primary photo
		</label>
		{#if issues.photo}<p class="fk-small text-destructive" role="alert">{issues.photo}</p>{/if}
		<button type="submit" class={primaryButtonClass} disabled={uploading}>
			{uploading ? 'Uploading...' : 'Add photo'}
		</button>
	</form>
</section>
