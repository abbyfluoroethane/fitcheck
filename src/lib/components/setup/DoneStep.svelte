<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Check from '@lucide/svelte/icons/check';
	import { primaryButtonClass, quietButtonClass } from '#lib/components/item/styles.ts';
	import type { SetupFormResult } from '#lib/setup/form.ts';
	import { previousStep, stepUrl } from '#lib/setup/steps.ts';
	import Notice from './Notice.svelte';

	let { complete, result }: { complete: boolean; result: SetupFormResult | null } = $props();

	const error = $derived(result?.step === 'done' ? result.error : undefined);
</script>

{#if complete}
	<div class="flex flex-col gap-4">
		<Notice kind="pass">fitcheck is set up.</Notice>
		<p class="text-base">
			You can change these settings at any time. Open Settings at the top of the page.
		</p>
		<div class="flex flex-col gap-3">
			<a href={resolve('/add')} class="{primaryButtonClass} no-underline">
				<Check class="size-5" aria-hidden="true" /> Add your first item
			</a>
			<a href={resolve('/')} class="{quietButtonClass} no-underline">Open the wardrobe</a>
		</div>
	</div>
{:else}
	<form method="POST" action="?step=done&/finish" use:enhance class="flex flex-col gap-4">
		<p class="text-base">
			That is all. Finish the setup to open fitcheck. The setup link then stops working, and this
			page becomes the Settings page. Only the owner can open it.
		</p>
		{#if error}<Notice kind="fail">{error}</Notice>{/if}
		<div class="flex items-center justify-between gap-3">
			<a
				href={resolve(stepUrl(previousStep('done') ?? 'done'))}
				class="{quietButtonClass} no-underline"
			>
				Back
			</a>
			<button type="submit" class={primaryButtonClass}>Finish setup</button>
		</div>
	</form>
{/if}
