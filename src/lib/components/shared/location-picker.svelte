<script lang="ts">
	// The location of a variant: a NativeSelect of the live locations in their order. It posts
	// `name` (default locationId) with the form. Put it in a Field.Field with a Field.Label `for` id.
	// It is 44 px with 16 px text on a phone (no iOS zoom on focus), 36 px from md:.
	import type { Location } from '../../shared/locations';
	import * as NativeSelect from '../ui/native-select';
	import { cn } from '../../utils';

	let {
		locations,
		value = $bindable(),
		id,
		name = 'locationId',
		disabled = false,
		invalid = false,
		class: className
	}: {
		/** The live locations in their order (LocationService.list). */
		locations: readonly Pick<Location, 'id' | 'name' | 'isDefault'>[];
		value: string;
		id?: string;
		/** The form field name. */
		name?: string;
		disabled?: boolean;
		invalid?: boolean;
		class?: string;
	} = $props();
</script>

<NativeSelect.Root
	{id}
	{name}
	{disabled}
	bind:value
	aria-invalid={invalid || undefined}
	class={cn(
		'w-full [&_select]:h-11 [&_select]:text-base md:[&_select]:h-9 md:[&_select]:text-sm',
		className
	)}
>
	{#each locations as location (location.id)}
		<NativeSelect.Option value={location.id}>{location.name}</NativeSelect.Option>
	{/each}
</NativeSelect.Root>
