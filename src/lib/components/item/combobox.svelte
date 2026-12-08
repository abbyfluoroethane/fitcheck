<script lang="ts">
	// Pick a value from a list or type a new one: the shadcn combobox pattern (Popover with
	// Command). A hidden input posts the value in a form.
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import { tick } from 'svelte';
	import { Button } from '../ui/button';
	import * as Command from '../ui/command';
	import * as Popover from '../ui/popover';
	import { newOption } from './item-view';

	let {
		id,
		name,
		value = $bindable(''),
		options,
		placeholder = 'Choose',
		searchPlaceholder = 'Search or type a new one',
		invalid = false,
		clearable = false
	}: {
		id: string;
		name: string;
		value: string;
		options: readonly string[];
		placeholder?: string;
		searchPlaceholder?: string;
		invalid?: boolean;
		/** Offers "None" to clear the value. */
		clearable?: boolean;
	} = $props();

	let open = $state(false);
	let search = $state('');
	let triggerRef = $state<HTMLButtonElement | null>(null);
	const typed = $derived(newOption(options, search));

	function pick(next: string) {
		value = next;
		open = false;
		search = '';
		void tick().then(() => triggerRef?.focus());
	}
</script>

<Popover.Root bind:open>
	<Popover.Trigger bind:ref={triggerRef}>
		{#snippet child({ props })}
			<Button
				{...props}
				{id}
				variant="outline"
				role="combobox"
				aria-expanded={open}
				aria-invalid={invalid || undefined}
				class="w-full justify-between font-normal"
			>
				<span class={['truncate', !value && 'text-muted-foreground']}>{value || placeholder}</span>
				<ChevronsUpDownIcon class="opacity-50" />
			</Button>
		{/snippet}
	</Popover.Trigger>
	<Popover.Content class="w-(--bits-popover-anchor-width) min-w-56 p-0" align="start">
		<Command.Root>
			<Command.Input placeholder={searchPlaceholder} bind:value={search} />
			<Command.List>
				{#if !typed}
					<Command.Empty>Type a name to add it.</Command.Empty>
				{/if}
				{#if typed}
					<Command.Group forceMount>
						<Command.Item value="new:{typed}" forceMount onSelect={() => pick(typed)}>
							<PlusIcon />
							<span class="truncate">Use “{typed}”</span>
						</Command.Item>
					</Command.Group>
				{/if}
				{#if options.length > 0 || clearable}
					<Command.Group>
						{#if clearable && value}
							<Command.Item value="__none" onSelect={() => pick('')}>
								<span class="text-muted-foreground">None</span>
							</Command.Item>
						{/if}
						{#each options as option (option)}
							<Command.Item
								value={option}
								data-checked={value.toLowerCase() === option.toLowerCase()}
								onSelect={() => pick(option)}
							>
								<span class="truncate">{option}</span>
							</Command.Item>
						{/each}
					</Command.Group>
				{/if}
			</Command.List>
		</Command.Root>
	</Popover.Content>
</Popover.Root>
<input type="hidden" {name} {value} />
