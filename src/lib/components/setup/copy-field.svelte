<script lang="ts">
	// A value to copy into another app: a read-only input with a copy button.
	import CheckIcon from '@lucide/svelte/icons/check';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import { toast } from 'svelte-sonner';
	import * as Field from '../ui/field';
	import * as InputGroup from '../ui/input-group';

	let { label, value, description }: { label: string; value: string; description?: string } =
		$props();

	const id = $props.id();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			toast.success(`Copied the ${label.toLowerCase()}`);
			setTimeout(() => (copied = false), 2000);
		} catch {
			toast.error('Could not copy. Select the text and copy it by hand');
		}
	}
</script>

<Field.Field>
	<Field.Label for={id}>{label}</Field.Label>
	<InputGroup.Root>
		<InputGroup.Input
			{id}
			{value}
			readonly
			spellcheck="false"
			class="font-mono text-xs"
			onfocus={(event: FocusEvent) => (event.currentTarget as HTMLInputElement).select()}
		/>
		<InputGroup.Addon align="inline-end">
			<InputGroup.Button size="icon-xs" aria-label="Copy the {label.toLowerCase()}" onclick={copy}>
				{#if copied}<CheckIcon />{:else}<CopyIcon />{/if}
			</InputGroup.Button>
		</InputGroup.Addon>
	</InputGroup.Root>
	{#if description}<Field.Description>{description}</Field.Description>{/if}
</Field.Field>
