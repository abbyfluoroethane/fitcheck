<script lang="ts">
	// The variant group of an item: the other colors and sizes of the same thing. Lists every
	// variant with its chips and status, adds a new variant, joins another group, or leaves the
	// group. The name, brand, model, category and section belong to the whole group.
	import { enhance, type SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import UngroupIcon from '@lucide/svelte/icons/ungroup';
	import { toast } from 'svelte-sonner';
	import type { Item, ItemDetail } from '../../shared/types';
	import { itemUrl } from '../../shell/nav';
	import { compareSizes } from '../../shared/sizes';
	import ColorSwatches from '../shared/color-swatches.svelte';
	import { FIT_NOTES_MAX } from '../../shared/styles';
	import SizePicker from '../shared/size-picker.svelte';
	import StylePicker from '../shared/style-picker.svelte';
	import StatusBadge from '../shared/status-badge.svelte';
	import VariantChips from '../shared/variant-chips.svelte';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import * as Dialog from '../ui/dialog';
	import * as Field from '../ui/field';
	import * as Item_ from '../ui/item';
	import { NativeSelect, NativeSelectOption } from '../ui/native-select';
	import { Spinner } from '../ui/spinner';
	import { Textarea } from '../ui/textarea';

	interface JoinTarget {
		id: string;
		name: string;
		section: string;
	}

	let { item, joinTargets }: { item: ItemDetail; joinTargets: JoinTarget[] } = $props();

	const all: Item[] = $derived(
		[item, ...item.variants].sort(
			(a, b) => a.color.localeCompare(b.color) || compareSizes(a, b) || a.id.localeCompare(b.id)
		)
	);
	const grouped = $derived(item.variants.length > 0);

	let addOpen = $state(false);
	let color = $state('');
	let fitNotes = $state('');
	let busy = $state<string | null>(null);
	let targetId = $state('');

	const failureText = (data: Record<string, unknown> | undefined, fallback: string) => {
		const issues = data?.issues as Record<string, string> | undefined;
		return issues ? (Object.values(issues)[0] ?? fallback) : fallback;
	};

	const submit =
		(name: string, done: string, after?: (data: Record<string, unknown>) => void): SubmitFunction =>
		() => {
			busy = name;
			return async ({ result, update }) => {
				busy = null;
				if (result.type === 'failure') {
					toast.error(failureText(result.data, 'That did not work. Reload the page.'));
					return;
				}
				if (result.type === 'success') {
					toast.success(done);
					if (after && result.data) after(result.data);
					else await update();
				} else {
					await update();
				}
			};
		};
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Variants</Card.Title>
		<Card.Description>
			{grouped
				? 'Other colors and sizes of this item. They share the name, brand and model.'
				: 'Add another color or size of this item, or group it with an item you have.'}
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if grouped}
			{#snippet row(variant: Item)}
				<Item_.Content class="min-w-0">
					<VariantChips variants={[variant]} />
				</Item_.Content>
				<Item_.Actions class="gap-2">
					{#if variant.id === item.id}<Badge variant="outline">This one</Badge>{/if}
					{#if variant.archivedAt}
						<Badge variant="secondary">Archived</Badge>
					{:else}
						<StatusBadge status={variant.status} />
					{/if}
				</Item_.Actions>
			{/snippet}
			<Item_.Group class="gap-2">
				{#each all as variant (variant.id)}
					{#if variant.id === item.id}
						<Item_.Root variant="muted" size="sm" class="flex-nowrap" aria-current="page">
							{@render row(variant)}
						</Item_.Root>
					{:else}
						<Item_.Root variant="outline" size="sm" class="flex-nowrap">
							{#snippet child({ props })}
								<a href={itemUrl(variant.id)} {...props}>{@render row(variant)}</a>
							{/snippet}
						</Item_.Root>
					{/if}
				{/each}
			</Item_.Group>
		{/if}

		<div class="flex flex-wrap gap-2">
			<Button variant="outline" size="sm" onclick={() => (addOpen = true)}>
				<PlusIcon />
				Add a variant
			</Button>
			{#if grouped}
				<form
					method="POST"
					action="?/leaveGroup"
					use:enhance={submit('leave', 'Taken out of the group')}
				>
					<Button type="submit" variant="ghost" size="sm" disabled={busy !== null}>
						{#if busy === 'leave'}<Spinner />{:else}<UngroupIcon />{/if}
						Take this one out
					</Button>
				</form>
			{/if}
		</div>

		{#if joinTargets.length > 0}
			<form
				method="POST"
				action="?/joinGroup"
				class="flex flex-col gap-2"
				use:enhance={submit('join', 'Grouped')}
			>
				<Field.Field>
					<Field.Label for="join-target">Group with another item</Field.Label>
					<div class="flex gap-2">
						<NativeSelect id="join-target" name="targetId" bind:value={targetId} class="min-w-0">
							<NativeSelectOption value="">Choose an item</NativeSelectOption>
							{#each joinTargets as target (target.id)}
								<NativeSelectOption value={target.id}>
									{target.name} · {target.section}
								</NativeSelectOption>
							{/each}
						</NativeSelect>
						<Button type="submit" variant="outline" disabled={!targetId || busy !== null}>
							{#if busy === 'join'}<Spinner />{/if}
							Group
						</Button>
					</div>
					<Field.Description>
						This item takes the name, brand, model and section of the item you choose.
					</Field.Description>
				</Field.Field>
			</form>
		{/if}
	</Card.Content>
</Card.Root>

<Dialog.Root bind:open={addOpen}>
	<Dialog.Content class="sm:max-w-md">
		<form
			method="POST"
			action="?/addVariant"
			class="flex flex-col gap-6"
			use:enhance={submit('add', 'Variant added', (data) => {
				addOpen = false;
				color = '';
				fitNotes = '';
				if (typeof data.id === 'string') void goto(itemUrl(data.id));
			})}
		>
			<Dialog.Header>
				<Dialog.Title>Add a variant of {item.name}</Dialog.Title>
				<Dialog.Description>It gets the same name, brand, model and section.</Dialog.Description>
			</Dialog.Header>
			<Field.Group>
				<Field.Field>
					<Field.Label id="variant-color-label">Color</Field.Label>
					<ColorSwatches name="color" bind:value={color} labelledby="variant-color-label" />
				</Field.Field>
				{#if addOpen}
					<!-- Starts on the system of this item, with no size chosen. -->
					<SizePicker
						idPrefix="variant"
						category={item.category}
						section={item.section}
						start={{ sizeSystem: null, size: null, sizeWidth: null }}
						startSystem={item.sizeSystem}
					/>
					<!-- Only fit: the other style fields belong to the group. -->
					<StylePicker
						idPrefix="variant"
						category={item.category}
						section={item.section}
						start={{}}
						only={['fit']}
					/>
				{/if}
				<Field.Field>
					<Field.Label for="variant-fit-notes">Fit notes</Field.Label>
					<Textarea
						id="variant-fit-notes"
						name="fitNotes"
						rows={2}
						maxlength={FIT_NOTES_MAX}
						bind:value={fitNotes}
					/>
				</Field.Field>
			</Field.Group>
			<Dialog.Footer>
				<Button type="submit" disabled={busy !== null}>
					{#if busy === 'add'}<Spinner />{/if}
					Add variant
				</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
