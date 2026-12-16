<script lang="ts">
	// The size of an item: a size system, then the size from its list. Chips for a short list, a
	// dropdown for shoes, waist and inseam for waist sizes, band and cup for bras, a text field for
	// Other. The system starts on the one the user picked last for the category. Nothing chosen
	// means no size. Posts `sizeSystem`, `size` and `sizeWidth`. The add and edit forms use it.
	import { onMount } from 'svelte';
	import {
		BRA_BAND_MAX,
		BRA_BAND_MIN,
		BRA_CUPS,
		INSEAMS,
		OTHER_SIZE_MAX,
		SIZE_SYSTEM_LABELS,
		SIZE_WIDTHS,
		SIZE_WIDTH_LABELS,
		WAISTS,
		braBandError,
		hasWidth,
		isSizeSystem,
		sizeValues,
		type SizeFields,
		type SizeSystem
	} from '../../shared/sizes';
	import type { Category } from '../../shared/types';
	import {
		hasChoice,
		pickerFrom,
		pickerKind,
		pickerPost,
		pickerSystems,
		preferredSystem,
		rememberKey,
		switchSystem,
		type PickerState
	} from '../../item-form/size-picker';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as NativeSelect from '../ui/native-select';
	import * as ToggleGroup from '../ui/toggle-group';

	let {
		idPrefix,
		category,
		section,
		start,
		startSystem = null,
		issues = {},
		disabled = false,
		picked = $bindable()
	}: {
		idPrefix: string;
		category: Category | '';
		section: string;
		/** The stored size, or the posted one after a refused save. */
		start: SizeFields;
		/** The system to start on when `start` has no size. Else the remembered or default one. */
		startSystem?: SizeSystem | null;
		issues?: Record<string, string>;
		disabled?: boolean;
		/** The picker state. A parent can bind it to clear the picker. */
		picked?: PickerState;
	} = $props();

	/** The system to start on, from the remembered one when the browser has it. */
	const fallback = (remembered: string | null) =>
		startSystem ?? preferredSystem(category, section, remembered);

	/* svelte-ignore state_referenced_locally */
	picked ??= pickerFrom(start, fallback(null));
	const picker = $derived(picked as PickerState);

	onMount(() => {
		// The remembered system needs localStorage, so it waits for the browser.
		if (!hasChoice(picker)) {
			picked = pickerFrom(start, fallback(localStorage.getItem(rememberKey(category))));
		}
	});

	// A new category or section moves an empty picker to the system that fits it.
	/* svelte-ignore state_referenced_locally */
	let lastPlace = $state(`${category}\n${section}`);
	$effect(() => {
		const place = `${category}\n${section}`;
		if (place === lastPlace) return;
		lastPlace = place;
		if (hasChoice(picker)) return;
		const remembered =
			typeof localStorage === 'undefined' ? null : localStorage.getItem(rememberKey(category));
		picked = switchSystem(picker, preferredSystem(category, section, remembered));
	});

	const systems = $derived(pickerSystems(category, section, picker.system));
	const kind = $derived(pickerKind(picker.system));
	const values = $derived(sizeValues(picker.system));
	const posted = $derived(pickerPost(picker));
	const id = (name: string) => `${idPrefix}-${name}`;

	let bandTouched = $state(false);
	const bandError = $derived(
		kind === 'bra' && bandTouched && picker.band.trim() !== '' ? braBandError(picker.band) : null
	);
	const sizeError = $derived(bandError ?? issues.size ?? issues.sizeSystem);

	function chooseSystem(event: Event & { currentTarget: HTMLSelectElement }) {
		const next = event.currentTarget.value;
		if (!isSizeSystem(next)) return;
		picked = switchSystem(picker, next);
		bandTouched = false;
		if (next !== 'other') localStorage.setItem(rememberKey(category), next);
	}

	/** A chosen chip is filled, like the category chips of quick add. */
	const ON =
		'data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary/90 data-[state=on]:hover:text-primary-foreground';

	const set = (patch: Partial<PickerState>) => (picked = { ...picker, ...patch });
	type Part = 'value' | 'waist' | 'inseam' | 'cup';
	/** A handler that puts the value of a select or a text field into one part of the state. */
	const setPart =
		(part: Part) => (event: Event & { currentTarget: HTMLSelectElement | HTMLInputElement }) =>
			set({ [part]: event.currentTarget.value });
	function setBand(event: Event & { currentTarget: HTMLInputElement }) {
		set({ band: event.currentTarget.value.replace(/\D/g, '').slice(0, 2) });
	}
</script>

<Field.Field data-invalid={sizeError ? true : undefined}>
	<Field.Label for={id('size-system')}>Size</Field.Label>
	<div class="flex flex-col gap-3">
		<NativeSelect.Root
			id={id('size-system')}
			class="w-full sm:w-64"
			value={picker.system}
			onchange={chooseSystem}
			{disabled}
			aria-label="Size system"
		>
			{#each systems as system (system)}
				<NativeSelect.Option value={system}>{SIZE_SYSTEM_LABELS[system]}</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>

		{#if kind === 'chips' || kind === 'one'}
			<ToggleGroup.Root
				type="single"
				variant="outline"
				spacing={2}
				aria-label="{SIZE_SYSTEM_LABELS[picker.system]} size"
				class="flex flex-wrap justify-start"
				value={picker.value}
				onValueChange={(value: string) => set({ value: value ?? '' })}
				{disabled}
			>
				{#if kind === 'one'}
					<ToggleGroup.Item value="one" class="h-9 px-3 {ON}">One size</ToggleGroup.Item>
				{:else}
					{#each values as value (value)}
						<ToggleGroup.Item {value} class="h-9 min-w-11 px-2.5 tabular-nums {ON}">
							{value}
						</ToggleGroup.Item>
					{/each}
				{/if}
			</ToggleGroup.Root>
			<Field.Description>Tap the chosen size again for no size.</Field.Description>
		{:else if kind === 'select'}
			<NativeSelect.Root
				id={id('size-value')}
				class="w-full sm:w-40"
				value={picker.value}
				onchange={setPart('value')}
				aria-label="{SIZE_SYSTEM_LABELS[picker.system]} size"
				aria-invalid={sizeError ? true : undefined}
				{disabled}
			>
				<NativeSelect.Option value="">No size</NativeSelect.Option>
				{#each values as value (value)}
					<NativeSelect.Option {value}>{value}</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
		{:else if kind === 'waist'}
			<div class="flex flex-wrap gap-3">
				<NativeSelect.Root
					class="w-32"
					value={picker.waist}
					onchange={setPart('waist')}
					aria-label="Waist"
					aria-invalid={sizeError ? true : undefined}
					{disabled}
				>
					<NativeSelect.Option value="">Waist</NativeSelect.Option>
					{#each WAISTS as value (value)}
						<NativeSelect.Option {value}>Waist {value}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
				<NativeSelect.Root
					class="w-36"
					value={picker.inseam}
					onchange={setPart('inseam')}
					aria-label="Inseam"
					{disabled}
				>
					<NativeSelect.Option value="">No inseam</NativeSelect.Option>
					{#each INSEAMS as value (value)}
						<NativeSelect.Option {value}>Inseam {value}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
			</div>
		{:else if kind === 'bra'}
			<div class="flex flex-wrap items-center gap-3">
				<Input
					id={id('bra-band')}
					class="h-9 w-20 tabular-nums"
					inputmode="numeric"
					maxlength={2}
					pattern="[0-9]*"
					autocomplete="off"
					placeholder="Band"
					aria-label="Band, {BRA_BAND_MIN} to {BRA_BAND_MAX}"
					aria-invalid={sizeError ? true : undefined}
					value={picker.band}
					oninput={setBand}
					onblur={() => (bandTouched = true)}
					{disabled}
				/>
				<NativeSelect.Root
					class="w-28"
					value={picker.cup}
					onchange={setPart('cup')}
					aria-label="Cup"
					{disabled}
				>
					<NativeSelect.Option value="">Cup</NativeSelect.Option>
					{#each BRA_CUPS as cup (cup)}
						<NativeSelect.Option value={cup}>{cup}</NativeSelect.Option>
					{/each}
				</NativeSelect.Root>
			</div>
			<Field.Description>Band {BRA_BAND_MIN} to {BRA_BAND_MAX}, US cups.</Field.Description>
		{:else if kind === 'text'}
			<Input
				id={id('size-text')}
				class="sm:w-64"
				maxlength={OTHER_SIZE_MAX}
				autocomplete="off"
				placeholder="For example 3X-4X"
				aria-label="Size"
				aria-invalid={sizeError ? true : undefined}
				value={picker.value}
				oninput={setPart('value')}
				{disabled}
			/>
		{/if}

		{#if hasWidth(picker.system)}
			<ToggleGroup.Root
				type="single"
				variant="outline"
				spacing={2}
				aria-label="Width"
				class="flex flex-wrap justify-start"
				value={picker.width || 'regular'}
				onValueChange={(value: string) =>
					set({ width: !value || value === 'regular' ? '' : value })}
				{disabled}
			>
				<ToggleGroup.Item value="regular" class="h-9 px-3 {ON}">Regular</ToggleGroup.Item>
				{#each SIZE_WIDTHS as width (width)}
					<ToggleGroup.Item value={width} class="h-9 px-3 {ON}">
						{SIZE_WIDTH_LABELS[width]}
					</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
		{/if}
	</div>
	<input type="hidden" name="sizeSystem" value={posted.sizeSystem} />
	<input type="hidden" name="size" value={posted.size} />
	<input type="hidden" name="sizeWidth" value={posted.sizeWidth} />
	{#if sizeError}<Field.Error>{sizeError}</Field.Error>{/if}
	{#if issues.sizeWidth}<Field.Error>{issues.sizeWidth}</Field.Error>{/if}
</Field.Field>
