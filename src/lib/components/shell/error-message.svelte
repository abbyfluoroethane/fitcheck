<script lang="ts">
	// The body of an error screen, in the app shell and outside it: the status, plain words and
	// two ways back (Closet, Add item).
	import PlusIcon from '@lucide/svelte/icons/plus';
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import { page } from '$app/state';
	import { CLOSET_PATH } from '../../closet/filters';
	import { addUrl } from '../../shell/nav';
	import { Brand } from '../shared';
	import { Button } from '../ui/button';
	import * as Empty from '../ui/empty';

	let {
		showMark = true,
		class: className
	}: {
		/** Shows the brand mark over the title. Off where the page already shows the brand. */
		showMark?: boolean;
		class?: string;
	} = $props();

	const isItem = $derived(page.route.id?.includes('/items/') ?? false);

	const title = $derived(
		page.status === 404
			? isItem
				? 'That item is not in your closet'
				: 'There is nothing at this address'
			: 'Something went wrong'
	);

	const description = $derived(
		page.status === 404
			? isItem
				? 'It may have been deleted, or the link is old. Look for it in your closet.'
				: 'The link may be old or have a typo. Go to your closet, or add an item.'
			: 'fitcheck could not open this screen. Try again in a moment, or go back to your closet.'
	);
</script>

<Empty.Root class={className}>
	<Empty.Header>
		{#if showMark}
			<Empty.Media class="mb-3">
				<Brand size="lg" />
			</Empty.Media>
		{/if}
		<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase tabular-nums">
			Error {page.status}
		</p>
		<Empty.Title class="font-heading text-2xl font-semibold tracking-tight text-balance">
			{title}
		</Empty.Title>
		<Empty.Description class="text-balance">{description}</Empty.Description>
	</Empty.Header>
	<Empty.Content>
		<div class="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
			<Button href={CLOSET_PATH} size="lg" class="h-11 md:h-9">
				<ShirtIcon data-icon="inline-start" aria-hidden="true" />
				Closet
			</Button>
			<Button href={addUrl()} size="lg" variant="outline" class="h-11 md:h-9">
				<PlusIcon data-icon="inline-start" aria-hidden="true" />
				Add item
			</Button>
		</div>
	</Empty.Content>
</Empty.Root>
