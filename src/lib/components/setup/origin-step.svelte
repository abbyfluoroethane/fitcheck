<script lang="ts">
	import { enhance } from '$app/forms';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { onMount } from 'svelte';
	import * as Alert from '../ui/alert';
	import * as Card from '../ui/card';
	import { originWarnings } from '../../setup/origin';
	import EnvValue from './env-value.svelte';
	import StepFooter from './step-footer.svelte';
	import StepHeader from './step-header.svelte';

	let { origin, requestOrigin }: { origin: string; requestOrigin: string } = $props();

	// The browser knows the real address. Before the page runs, the server's view is the fallback.
	let browserOrigin = $state<string | null>(null);
	onMount(() => {
		browserOrigin = location.origin;
	});
	const warnings = $derived(originWarnings(origin, browserOrigin ?? requestOrigin));
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<StepHeader step="origin" />
	<form method="POST" use:enhance class="contents">
		<input type="hidden" name="step" value="origin" />
		<Card.Content class="flex flex-col gap-4">
			<p class="text-sm">
				fitcheck uses this address for sign-in cookies, the Pocket ID callback and the Claude
				connector. It must be the exact address that you type in the browser.
			</p>
			<EnvValue label="Public URL" name="ORIGIN" value={origin} />
			{#if warnings.length === 0}
				<Alert.Root>
					<CircleCheckIcon />
					<Alert.Title>The address matches</Alert.Title>
					<Alert.Description>This page is on {origin}.</Alert.Description>
				</Alert.Root>
			{/if}
			{#each warnings as warning (warning.kind)}
				<Alert.Root variant={warning.kind === 'mismatch' ? 'destructive' : 'default'}>
					{#if warning.kind === 'mismatch'}<CircleAlertIcon />{:else}<TriangleAlertIcon />{/if}
					<Alert.Title>
						{warning.kind === 'mismatch' ? 'The address does not match' : 'No https'}
					</Alert.Title>
					<Alert.Description>{warning.message}</Alert.Description>
				</Alert.Root>
			{/each}
		</Card.Content>
		<StepFooter step="origin" action="next" />
	</form>
</Card.Root>
