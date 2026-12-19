<script lang="ts">
	// The fit status of the item screen: how this variant fits the user now. A pick posts only the
	// fit status to the save action, the same way as the status switch. An inferred value shows
	// as inferred, with Confirm to keep it by hand. A value set by hand has "Use inferred", which
	// clears it, so the size and the current size infer it again.
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { FIT_STATUSES, FIT_STATUS_LABELS, type FitStatus } from '../../shared/fit-status';
	import { formatSize, SIZE_SYSTEM_LABELS } from '../../shared/sizes';
	import type { Item } from '../../shared/types';
	import { PROFILE_PATH } from '../../shell/nav';
	import { SEGMENT, segmentRow } from '../../item-form/look';
	import { Button } from '../ui/button';
	import * as ToggleGroup from '../ui/toggle-group';

	let {
		item,
		currentSize
	}: {
		item: Item;
		/** The user's current size in the item's size system, or null when there is none. */
		currentSize: string | null;
	} = $props();

	// The row shows the pick at once. A new load sets it again.
	let value = $derived<FitStatus | ''>(item.fitStatus ?? '');
	/** What the form posts: a value, or '' to clear the value set by hand. */
	let posted = $state<string>('');
	let formRef = $state<HTMLFormElement | null>(null);

	const inferred = $derived(item.fitStatusSource === 'inferred');
	const manual = $derived(item.fitStatusSource === 'manual');
	const currentText = $derived(
		item.sizeSystem && currentSize
			? formatSize({ sizeSystem: item.sizeSystem, size: currentSize, sizeWidth: null }, 'long')
			: null
	);

	async function post(next: string) {
		posted = next;
		await tick();
		formRef?.requestSubmit();
	}

	// A click on the picked value gives ''. Keep the value: Use inferred is the way to clear it.
	function change(next: string) {
		const status = FIT_STATUSES.find((name) => name === next);
		if (!status) return;
		value = status;
		void post(status);
	}
</script>

<form
	bind:this={formRef}
	method="POST"
	action="?/save"
	class="grid gap-2"
	use:enhance={() => {
		const picked = posted;
		return async ({ result }) => {
			if (result.type === 'success') {
				toast.success(
					picked
						? `Sizing set to ${FIT_STATUS_LABELS[picked as FitStatus]}`
						: 'Sizing is inferred again'
				);
				await invalidateAll();
				return;
			}
			value = item.fitStatus ?? '';
			toast.error('The sizing did not change. Try again.');
		};
	}}
>
	<div class="flex items-baseline justify-between gap-2">
		<span class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Sizing</span>
		{#if inferred}
			<span class="text-xs text-muted-foreground">Inferred</span>
		{/if}
	</div>
	<ToggleGroup.Root
		type="single"
		variant="outline"
		spacing={1}
		bind:value={() => value, change}
		aria-label="Sizing"
		class={segmentRow(FIT_STATUSES.length)}
	>
		{#each FIT_STATUSES as status (status)}
			<ToggleGroup.Item
				value={status}
				aria-label={FIT_STATUS_LABELS[status]}
				class="{SEGMENT} px-0.5 text-xs sm:text-sm {inferred && value === status
					? 'border-dashed'
					: ''}"
			>
				{FIT_STATUS_LABELS[status]}
			</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
	<input type="hidden" name="fitStatus" value={posted} />
	<div class="flex min-h-9 flex-wrap items-center justify-between gap-x-3 gap-y-1">
		<p class="text-xs text-muted-foreground">
			{#if inferred && currentText}
				From your current size, {currentText}.
			{:else if manual}
				Set by you. A new current size does not change it.
			{:else if item.sizeSystem && item.sizeSystem !== 'other' && item.sizeSystem !== 'one_size'}
				No current {SIZE_SYSTEM_LABELS[item.sizeSystem]} size.
				<a href={PROFILE_PATH} class="underline underline-offset-2">Set it in your profile</a>, or
				pick one.
			{:else}
				Pick how it fits you now.
			{/if}
		</p>
		{#if inferred && item.fitStatus}
			<Button
				type="button"
				size="sm"
				variant="outline"
				class="h-9 px-3 md:h-7"
				onclick={() => post(item.fitStatus ?? '')}
			>
				Confirm
			</Button>
		{:else if manual}
			<Button
				type="button"
				size="sm"
				variant="ghost"
				class="h-9 px-3 md:h-7"
				onclick={() => post('')}
			>
				{currentSize ? 'Use inferred' : 'Clear'}
			</Button>
		{/if}
	</div>
</form>
