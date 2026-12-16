<script lang="ts">
	// The search box of the closet. It sets q in the URL after a short pause in typing, or at once
	// on Enter.
	import SearchIcon from '@lucide/svelte/icons/search';
	import XIcon from '@lucide/svelte/icons/x';
	import { untrack } from 'svelte';
	import type { ClosetState } from '../../closet/filters';
	import { cn } from '../../utils';
	import * as InputGroup from '../ui/input-group';
	import { showCloset } from './navigate';

	let { closet, class: className }: { closet: ClosetState; class?: string } = $props();

	const PAUSE_MS = 300;

	let value = $state(untrack(() => closet.q ?? ''));
	/** The text that the URL has or will have soon. */
	let sent = untrack(() => closet.q ?? '');
	let timer: ReturnType<typeof setTimeout> | undefined;

	// Follow the URL when something else changes q, such as "Clear filters".
	$effect(() => {
		const q = closet.q ?? '';
		untrack(() => {
			if (q !== sent) {
				clearTimeout(timer);
				value = q;
				sent = q;
			}
		});
	});

	function send() {
		clearTimeout(timer);
		const q = value.trim();
		if (q === sent) return;
		sent = q;
		void showCloset({ ...closet, q: q || null }, { replace: true });
	}

	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(send, PAUSE_MS);
	}

	function clear() {
		value = '';
		send();
	}

	$effect(() => () => clearTimeout(timer));
</script>

<form
	role="search"
	class={cn('min-w-0', className)}
	onsubmit={(event) => {
		event.preventDefault();
		send();
	}}
>
	<InputGroup.Root class="h-11 md:h-9">
		<InputGroup.Addon class="ps-3">
			<SearchIcon />
		</InputGroup.Addon>
		<InputGroup.Input
			type="search"
			name="q"
			placeholder="Search name, brand, color"
			aria-label="Search the closet"
			autocomplete="off"
			enterkeyhint="search"
			class="h-full text-base md:text-sm [&::-webkit-search-cancel-button]:hidden"
			bind:value
			{oninput}
		/>
		{#if value}
			<InputGroup.Addon align="inline-end">
				<InputGroup.Button
					size="icon-sm"
					class="size-9 md:size-7"
					aria-label="Clear search"
					onclick={clear}
				>
					<XIcon />
				</InputGroup.Button>
			</InputGroup.Addon>
		{/if}
	</InputGroup.Root>
</form>
