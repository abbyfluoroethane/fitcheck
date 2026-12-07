<script lang="ts">
	// A value to copy into another app, with a copy button. Without JavaScript the text is
	// still there to select.
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';

	let { label, value }: { label: string; value: string } = $props();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			copied = false;
		}
	}
</script>

<div class="flex flex-col gap-1">
	<span class="fk-label">{label}</span>
	<div class="flex items-stretch border border-input">
		<code class="min-w-0 flex-1 overflow-x-auto px-3 py-3 text-sm break-all select-all">
			{value}
		</code>
		<button
			type="button"
			class="flex min-h-12 min-w-12 items-center justify-center border-l border-input text-muted-foreground hover:bg-accent hover:text-accent-foreground"
			aria-label="Copy {label}"
			onclick={copy}
		>
			{#if copied}
				<Check class="size-5" aria-hidden="true" />
			{:else}
				<Copy class="size-5" aria-hidden="true" />
			{/if}
		</button>
	</div>
	<span class="fk-small fk-muted min-h-5" aria-live="polite">{copied ? 'Copied.' : ''}</span>
</div>
