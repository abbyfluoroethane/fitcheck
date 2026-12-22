<script lang="ts">
	// The item screen: the header with Edit and the "⋯" menu (archive), the status quick switch,
	// the fit status, the photos, the details with edit in place, and the variants.
	import { enhance } from '$app/forms';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import ImageOffIcon from '@lucide/svelte/icons/image-off';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Page } from '#lib/components/shared/index.ts';
	import {
		ItemArchive,
		ItemEditForm,
		ItemFacts,
		ItemFitStatus,
		ItemHeader,
		ItemPhotos,
		ItemStatus,
		ItemVariants,
		ItemWear
	} from '#lib/components/item/index.ts';
	import * as Alert from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { FLAT_ON_PHONE } from '#lib/components/item/item-view.ts';
	import { cn } from '#lib/utils.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const item = $derived(data.item);
	const archived = $derived(item.archivedAt !== null);
	let editing = $state(false);
	let editButton = $state<HTMLButtonElement | null>(null);

	let detailsCard = $state<HTMLElement | null>(null);

	async function startEditing() {
		editing = true;
		await tick();
		detailsCard?.scrollIntoView({ block: 'start', behavior: 'smooth' });
	}

	async function doneEditing() {
		editing = false;
		await tick();
		editButton?.focus();
	}
</script>

<Page width="full" class="mx-auto max-w-5xl">
	{#if archived}
		<Alert.Root>
			<ArchiveIcon />
			<Alert.Title>This item is archived</Alert.Title>
			<Alert.Description>It does not show in the closet or the counts.</Alert.Description>
			<Alert.Action>
				<form
					method="POST"
					action="?/unarchive"
					use:enhance={() =>
						async ({ result, update }) => {
							if (result.type === 'success') toast.success(`Unarchived ${item.name}`);
							await update();
						}}
				>
					<Button type="submit" size="sm" variant="outline">Unarchive</Button>
				</form>
			</Alert.Action>
		</Alert.Root>
	{/if}

	{#if data.photoError}
		<Alert.Root variant="destructive">
			<ImageOffIcon />
			<Alert.Title>The item is saved, the photo is not</Alert.Title>
			<Alert.Description>
				The photo could not be read. Add it again with Add photo, or try another file.
			</Alert.Description>
		</Alert.Root>
	{/if}

	<div
		class="grid gap-8 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr] lg:gap-x-10 lg:gap-y-8"
	>
		<div class="flex min-w-0 flex-col gap-4 lg:col-start-2">
			<ItemHeader {item}>
				{#snippet actions()}
					<Button
						bind:ref={editButton}
						variant="outline"
						class="h-11 px-3 text-sm md:h-9"
						disabled={editing}
						onclick={startEditing}
					>
						<PencilIcon />
						Edit
					</Button>
					{#if !archived}<ItemArchive name={item.name} />{/if}
				{/snippet}
			</ItemHeader>
			<ItemStatus status={item.status} />
			<ItemFitStatus {item} currentSize={data.currentSize} />
			<ItemWear {item} locations={data.locations} />
		</div>

		<div class="min-w-0 self-start lg:sticky lg:top-16 lg:col-start-1 lg:row-span-3 lg:row-start-1">
			<ItemPhotos {item} canRemoveBackground={data.canRemoveBackground} />
		</div>

		<Card.Root
			bind:ref={detailsCard}
			class={cn(FLAT_ON_PHONE, 'min-w-0 scroll-mt-16 overflow-visible lg:col-start-2')}
		>
			<Card.Header>
				<Card.Title class="text-lg font-semibold tracking-tight">
					{editing ? 'Edit details' : 'Details'}
				</Card.Title>
			</Card.Header>
			<Card.Content>
				{#if editing}
					<ItemEditForm
						{item}
						categorySections={data.categorySections}
						fieldValues={data.fieldValues}
						tags={data.tags}
						locations={data.locations}
						onDone={doneEditing}
					/>
				{:else}
					<ItemFacts {item} onEdit={startEditing} />
				{/if}
			</Card.Content>
		</Card.Root>

		<div class="min-w-0 lg:col-start-2">
			<ItemVariants {item} joinTargets={data.joinTargets} locations={data.locations} />
		</div>
	</div>
</Page>
