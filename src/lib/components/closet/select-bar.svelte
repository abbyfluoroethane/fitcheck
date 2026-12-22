<script lang="ts">
	// The action bar of select mode, at the bottom of the closet and of the laundry screen: the
	// count of selected items, Move to… (the locations), Mark dirty, Mark clean and Cancel. A pick
	// posts one form to the `bulk` action of the screen. On a phone the two marks fold into one
	// "Mark as…" menu, so the bar stays one row. The laundry screen gives no locations and only the
	// clean mark, so its bar is the count, Mark clean and Cancel. The bar is sticky in the page, so
	// it stays clear of the sidebar and leaves room under the last row of cards.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import ChevronUpIcon from '@lucide/svelte/icons/chevron-up';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { actionUrl, markedText, movedText, selectedText } from '../../closet/select';
	import type { Location } from '../../shared/locations';
	import { WEAR_LABELS, type Wear } from '../../shared/wear';
	import { cn } from '../../utils';
	import { Button } from '../ui/button';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import { Spinner } from '../ui/spinner';

	let {
		ids,
		locations = [],
		marks = ['dirty', 'clean'],
		onDone,
		onCancel,
		class: className
	}: {
		/** The selected item ids. */
		ids: string[];
		/** The locations of "Move to…". Empty: the bar has no move. */
		locations?: Location[];
		/** The wear states that the bar can mark. One state shows as one main button. */
		marks?: readonly Wear[];
		/** Called after a change that worked, once the closet has reloaded. */
		onDone: () => void;
		onCancel: () => void;
		class?: string;
	} = $props();

	let formRef = $state<HTMLFormElement | null>(null);
	let change = $state<{ locationId?: string; wear?: Wear }>({});
	let busy = $state(false);
	const none = $derived(ids.length === 0);

	async function post(next: { locationId?: string; wear?: Wear }) {
		change = next;
		await tick();
		formRef?.requestSubmit();
	}
</script>

<form
	bind:this={formRef}
	method="POST"
	action={actionUrl(page.url.searchParams, 'bulk')}
	aria-label="Change the selected items"
	class={cn(
		'sticky bottom-0 z-10 -mx-4 -mb-[max(env(safe-area-inset-bottom),1.5rem)] flex items-center gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur md:-mx-6 md:px-6',
		className
	)}
	use:enhance={() => {
		const sent = change;
		busy = true;
		return async ({ result, update }) => {
			if (result.type === 'success') {
				const count = Number(result.data?.count ?? 0);
				await update();
				busy = false;
				toast.success(
					sent.locationId
						? movedText(
								count,
								locations.find((entry) => entry.id === sent.locationId)
							)
						: markedText(count, sent.wear ?? 'clean')
				);
				onDone();
				return;
			}
			busy = false;
			const message = result.type === 'failure' ? result.data?.error : undefined;
			toast.error(typeof message === 'string' ? message : 'The items did not change. Try again.');
		};
	}}
>
	{#each ids as id (id)}
		<input type="hidden" name="id" value={id} />
	{/each}
	{#if change.locationId}<input type="hidden" name="locationId" value={change.locationId} />{/if}
	{#if change.wear}<input type="hidden" name="wear" value={change.wear} />{/if}

	<p class="min-w-0 flex-1 truncate text-sm font-medium tabular-nums" aria-live="polite">
		{#if busy}<Spinner class="me-1.5 inline-block align-[-2px]" />{/if}{selectedText(ids.length)}
	</p>

	{#if locations.length > 0}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger disabled={none || busy}>
				{#snippet child({ props })}
					<Button {...props} variant="outline" class="h-11 px-3 text-sm md:h-9">
						Move to…
						<ChevronUpIcon data-icon="inline-end" class="hidden sm:block" />
					</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content side="top" align="end" sideOffset={8} class="min-w-44 rounded-lg">
				<DropdownMenu.Label class="text-xs text-muted-foreground">Move to</DropdownMenu.Label>
				{#each locations as location (location.id)}
					<DropdownMenu.Item
						class="min-h-11 md:min-h-8"
						onclick={() => post({ locationId: location.id })}
					>
						<span class="truncate">{location.name}</span>
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}

	{#if marks.length === 1}
		<Button
			type="button"
			class="h-11 px-3 text-sm md:h-9"
			disabled={none || busy}
			onclick={() => post({ wear: marks[0] })}
		>
			Mark {marks[0]}
		</Button>
	{:else if marks.length > 1}
		<!-- A phone has no room for one button per state. -->
		<DropdownMenu.Root>
			<DropdownMenu.Trigger disabled={none || busy}>
				{#snippet child({ props })}
					<Button {...props} variant="outline" class="h-11 px-3 text-sm sm:hidden">Mark as…</Button>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content side="top" align="end" sideOffset={8} class="min-w-36 rounded-lg">
				<DropdownMenu.Label class="text-xs text-muted-foreground">Mark as</DropdownMenu.Label>
				{#each marks as wear (wear)}
					<DropdownMenu.Item class="min-h-11 md:min-h-8" onclick={() => post({ wear })}>
						{WEAR_LABELS[wear]}
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		{#each marks as wear (wear)}
			<Button
				type="button"
				variant="outline"
				class="hidden h-11 px-3 text-sm sm:inline-flex md:h-9"
				disabled={none || busy}
				onclick={() => post({ wear })}
			>
				Mark {wear}
			</Button>
		{/each}
	{/if}

	<Button type="button" variant="ghost" class="h-11 px-3 text-sm md:h-9" onclick={onCancel}>
		Cancel
	</Button>
</form>
