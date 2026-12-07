<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { originWarnings } from '#lib/setup/origin.ts';
	import Notice from './Notice.svelte';
	import EnvValue from './EnvValue.svelte';
	import StepNav from './StepNav.svelte';

	let { origin, requestOrigin }: { origin: string; requestOrigin: string } = $props();

	// The browser knows the real address. Without JavaScript, the server's view is the fallback.
	let browserOrigin = $state<string | null>(null);
	onMount(() => {
		browserOrigin = location.origin;
	});
	const warnings = $derived(originWarnings(origin, browserOrigin ?? requestOrigin));
</script>

<form method="POST" use:enhance class="flex flex-col gap-4">
	<input type="hidden" name="step" value="origin" />
	<p class="text-base">
		fitcheck uses this address for sign-in cookies, the Pocket ID callback and the Claude connector.
		It must be the exact address you type in the browser.
	</p>
	<EnvValue label="Public URL" name="ORIGIN" value={origin} />
	{#if warnings.length === 0}
		<Notice kind="pass">This page is on {origin}. That matches.</Notice>
	{/if}
	{#each warnings as warning (warning.kind)}
		<Notice kind={warning.kind === 'mismatch' ? 'fail' : 'warn'}>{warning.message}</Notice>
	{/each}
	<p class="fk-small fk-muted">
		The server reads ORIGIN when it starts. To change it, set ORIGIN and start the server again.
	</p>
	<StepNav step="origin" action="next" />
</form>
