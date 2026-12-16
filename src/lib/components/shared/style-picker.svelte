<script lang="ts">
	// The style of an item: fit, cut, rise, length and the rest. It shows only the fields that the
	// category and section offer (styleFieldsFor). Each list field has one control in every
	// category (LIST_CONTROLS): an equal-width segmented row for 2 to 4 options, wrapping chips
	// for 5 to 8, a dropdown for a long list. Tap the chosen segment or chip again to clear it. A number is inches, checked when the field loses
	// focus. Shorts have an "Inches | Length" switch. Posts each field that it shows by its name,
	// '' when not set. The add and edit forms use it. The add-variant dialog shows only fit.
	import { onMount } from 'svelte';
	import type { StyleField, StyleSpec } from '../../shared/styles';
	import type { Category } from '../../shared/types';
	import {
		SHORTS_MODE_KEY,
		cleanNumber,
		isShortsMode,
		listControl,
		numberError,
		optionsWith,
		pickerSpecs,
		showsShortsSwitch,
		startShortsMode,
		stylePost,
		styleStateFrom,
		visibleSpecs,
		withHeelHeight,
		type ShortsMode,
		type StyleStart,
		type StyleState
	} from '../../item-form/style-picker';
	import {
		CHIP,
		CHIP_ROW,
		FIELD,
		INVALID_LABEL,
		SEGMENT,
		TOUCH_CONTROLS,
		segmentRow
	} from '../../item-form/look';
	import { cn } from '../../utils';
	import * as Field from '../ui/field';
	import * as InputGroup from '../ui/input-group';
	import * as NativeSelect from '../ui/native-select';
	import * as ToggleGroup from '../ui/toggle-group';

	let {
		idPrefix,
		category,
		section,
		start,
		only,
		issues = {},
		disabled = false,
		picked = $bindable()
	}: {
		idPrefix: string;
		category: Category | '';
		section: string;
		/** The stored values, or the posted ones after a refused save. */
		start: StyleStart;
		/** Show only these fields. */
		only?: readonly StyleField[];
		issues?: Record<string, string>;
		disabled?: boolean;
		/** The picker state. A parent can bind it to clear the picker. */
		picked?: StyleState;
	} = $props();

	/* svelte-ignore state_referenced_locally */
	picked ??= styleStateFrom(start);
	const values = $derived(picked as StyleState);

	/* svelte-ignore state_referenced_locally */
	let mode = $state<ShortsMode>(startShortsMode(values, null));

	const specs = $derived(pickerSpecs(category, section, only));
	const shown = $derived(visibleSpecs(specs, mode, values));
	const posted = $derived(stylePost(values, specs));
	const id = (field: string) => `${idPrefix}-style-${field}`;

	onMount(() => {
		// The remembered mode needs localStorage, so it waits for the browser.
		mode = startShortsMode(values, localStorage.getItem(SHORTS_MODE_KEY));
	});
	function chooseMode(next: string) {
		if (!isShortsMode(next)) return;
		mode = next;
		localStorage.setItem(SHORTS_MODE_KEY, next);
	}

	/** True when the heel class was filled from the heel height. */
	let heelAuto = $state(false);
	/** The errors of the number fields, set when a field loses focus. */
	let numberErrors = $state<Partial<Record<StyleField, string>>>({});

	const set = (field: StyleField, value: string) => (picked = { ...values, [field]: value });

	function chooseList(field: StyleField, value: string) {
		if (field === 'heel') heelAuto = false;
		set(field, value ?? '');
	}

	function typeNumber(field: StyleField, event: Event & { currentTarget: HTMLInputElement }) {
		const text = event.currentTarget.value;
		if (field === 'heelHeight') {
			const next = withHeelHeight(values, text, heelAuto);
			picked = next.state;
			heelAuto = next.auto;
		} else {
			set(field, text);
		}
		if (numberErrors[field]) numberErrors = { ...numberErrors, [field]: undefined };
	}

	function checkNumber(field: StyleField) {
		const text = values[field];
		const error = numberError(field, text, category, section);
		numberErrors = { ...numberErrors, [field]: error ?? undefined };
		if (!error) set(field, cleanNumber(field, text));
	}

	const errorOf = (field: StyleField) => numberErrors[field] ?? issues[field];
</script>

{#snippet modeSwitch()}
	<ToggleGroup.Root
		type="single"
		variant="outline"
		spacing={1}
		aria-label="Length as"
		class={segmentRow(2)}
		value={mode}
		onValueChange={chooseMode}
		{disabled}
	>
		<ToggleGroup.Item value="inches" class={SEGMENT}>Inches</ToggleGroup.Item>
		<ToggleGroup.Item value="length" class={SEGMENT}>Length</ToggleGroup.Item>
	</ToggleGroup.Root>
{/snippet}

{#snippet control(spec: StyleSpec)}
	{@const value = values[spec.field]}
	{@const error = errorOf(spec.field)}
	{#if spec.kind === 'number'}
		<InputGroup.Root class="w-32!" data-disabled={disabled ? true : undefined}>
			<InputGroup.Input
				id={id(spec.field)}
				inputmode="decimal"
				autocomplete="off"
				class="tabular-nums"
				aria-invalid={error ? true : undefined}
				{value}
				oninput={(event: Event & { currentTarget: HTMLInputElement }) =>
					typeNumber(spec.field, event)}
				onblur={() => checkNumber(spec.field)}
				{disabled}
			/>
			<InputGroup.Addon align="inline-end">
				<InputGroup.Text>in</InputGroup.Text>
			</InputGroup.Addon>
		</InputGroup.Root>
	{:else if listControl(spec) === 'select'}
		<NativeSelect.Root
			id={id(spec.field)}
			class="w-full sm:w-64"
			{value}
			onchange={(event: Event & { currentTarget: HTMLSelectElement }) =>
				chooseList(spec.field, event.currentTarget.value)}
			aria-invalid={error ? true : undefined}
			{disabled}
		>
			<NativeSelect.Option value="">Not set</NativeSelect.Option>
			{#each optionsWith(spec, value) as option (option.value)}
				<NativeSelect.Option value={option.value}>{option.label}</NativeSelect.Option>
			{/each}
		</NativeSelect.Root>
	{:else}
		{@const options = optionsWith(spec, value)}
		{@const segmented = listControl(spec) === 'segmented'}
		<ToggleGroup.Root
			type="single"
			variant="outline"
			spacing={1}
			aria-labelledby={id(`${spec.field}-label`)}
			class={segmented ? segmentRow(options.length) : CHIP_ROW}
			{value}
			onValueChange={(next: string) => chooseList(spec.field, next)}
			{disabled}
		>
			{#each options as option (option.value)}
				<ToggleGroup.Item value={option.value} class={segmented ? SEGMENT : CHIP}>
					{option.label}
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
	{/if}
{/snippet}

{#each shown as spec (spec.field)}
	{@const error = errorOf(spec.field)}
	{@const toggles = spec.kind === 'list' && listControl(spec) !== 'select'}
	{@const withSwitch =
		(spec.field === 'length' || spec.field === 'inseam') && showsShortsSwitch(specs, values)}
	<Field.Field data-invalid={error ? true : undefined} class={cn(FIELD, TOUCH_CONTROLS)}>
		{#if toggles}
			<Field.Label id={id(`${spec.field}-label`)} class={INVALID_LABEL}>{spec.label}</Field.Label>
		{:else}
			<Field.Label for={id(spec.field)} class={INVALID_LABEL}>{spec.label}</Field.Label>
		{/if}
		{#if withSwitch}{@render modeSwitch()}{/if}
		{@render control(spec)}
		{#if error}<Field.Error>{error}</Field.Error>{/if}
	</Field.Field>
{/each}

{#each Object.entries(posted) as [name, value] (name)}
	<input type="hidden" {name} {value} />
{/each}
