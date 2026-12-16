<script lang="ts">
	// A value to copy into another app: a read-only input with a copy button.
	import CheckIcon from '@lucide/svelte/icons/check';
	import CopyIcon from '@lucide/svelte/icons/copy';
	import { toast } from 'svelte-sonner';
	import * as Field from '../ui/field';
	import * as InputGroup from '../ui/input-group';
	import { copiedMessage, inSentence } from '../../setup/copy';

	let { label, value, description }: { label: string; value: string; description?: string } =
		$props();

	const id = $props.id();
	let copied = $state(false);

	async function copy() {
		try {
			await navigator.clipboard.writeText(value);
			copied = true;
			toast.success(copiedMessage(label));
			setTimeout(() => (copied = false), 2000);
		} catch {
			toast.error('Could not copy. Select the text and copy it by hand');
		}
	}
</script>

<Field.Field>
	<Field.Label for={id} class="text-sm">{label}</Field.Label>
	<InputGroup.Root class="h-11 md:h-9">
		<InputGroup.Input
			{id}
			{value}
			readonly
			spellcheck="false"
			class="font-mono text-xs"
			onfocus={(event: FocusEvent) => (event.currentTarget as HTMLInputElement).select()}
		/>
		<InputGroup.Addon align="inline-end">
			<InputGroup.Button
				size="icon-sm"
				class="size-9 md:size-7"
				aria-label="Copy the {inSentence(label)}"
				onclick={copy}
			>
				{#if copied}<CheckIcon />{:else}<CopyIcon />{/if}
			</InputGroup.Button>
		</InputGroup.Addon>
	</InputGroup.Root>
	{#if description}<Field.Description>{description}</Field.Description>{/if}
</Field.Field>
