<script lang="ts">
	// The item screen: the photos, the status quick switch, the details with edit in place,
	// and archive. Work package B owns this file.
	import { enhance } from '$app/forms';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import ImageOffIcon from '@lucide/svelte/icons/image-off';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import {
		ItemArchive,
		ItemEditForm,
		ItemFacts,
		ItemPhotos,
		ItemStatus,
		ItemVariants
	} from '#lib/components/item/index.ts';
	import * as Alert from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { Separator } from '#lib/components/ui/separator/index.ts';
	import { CATEGORY_LABELS } from '#lib/shared/types.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const item = $derived(data.item);
	const archived = $derived(item.archivedAt !== null);
	let editing = $state(false);
	let editButton = $state<HTMLButtonElement | null>(null);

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

	<div class="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
		<div class="lg:sticky lg:top-16">
			<ItemPhotos {item} canRemoveBackground={data.canRemoveBackground} />
		</div>

		<div class="flex min-w-0 flex-col gap-6">
			<div class="flex flex-col gap-3">
				<PageHeader
					title={item.name}
					description="{CATEGORY_LABELS[item.category]} / {item.section}"
				/>
				<ItemStatus status={item.status} />
			</div>

			<Card.Root>
				<Card.Header>
					<Card.Title>{editing ? 'Edit details' : 'Details'}</Card.Title>
					{#if !editing}
						<Card.Action>
							<Button
								bind:ref={editButton}
								variant="outline"
								size="sm"
								onclick={() => (editing = true)}
							>
								<PencilIcon />
								Edit
							</Button>
						</Card.Action>
					{/if}
				</Card.Header>
				<Card.Content>
					{#if editing}
						<ItemEditForm
							{item}
							categorySections={data.categorySections}
							fieldValues={data.fieldValues}
							tags={data.tags}
							onDone={doneEditing}
						/>
					{:else}
						<ItemFacts {item} />
					{/if}
				</Card.Content>
			</Card.Root>

			<ItemVariants {item} joinTargets={data.joinTargets} />

			{#if !archived}
				<Separator />
				<ItemArchive name={item.name} />
			{/if}
		</div>
	</div>
</Page>
