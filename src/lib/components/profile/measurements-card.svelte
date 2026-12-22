<script lang="ts">
	// The measurements of the profile: the latest of each kind, a form to add new ones on one date,
	// and the unit switch. Old measurements stay as history. Lengths are stored in cm and shown in
	// the unit of the profile.
	import { enhance } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { measurementField } from '../../profile/form';
	import {
		formatLength,
		fromCm,
		LENGTH_UNITS,
		MEASUREMENT_LABELS,
		MEASUREMENTS,
		type LengthUnit,
		type Profile
	} from '../../shared/profile';
	import { FIELD, INVALID_LABEL, SEGMENT, TOUCH_CONTROLS, segmentRow } from '../../item-form/look';
	import { cn } from '../../utils';
	import SettingsSection from '../settings/settings-section.svelte';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as InputGroup from '../ui/input-group';
	import * as ToggleGroup from '../ui/toggle-group';

	let {
		profile,
		issues = {},
		values = {}
	}: {
		profile: Profile;
		/** The issues of a refused save, by form field. */
		issues?: Record<string, string>;
		/** The posted values of a refused save. */
		values?: Record<string, string>;
	} = $props();

	const unit = $derived(profile.lengthUnit);
	// The local date (YYYY-MM-DD), in the time zone of the server (TZ) or the browser.
	const today = () => new Date().toLocaleDateString('en-CA');
	let unitForm = $state<HTMLFormElement | null>(null);
	let pickedUnit = $derived<LengthUnit>(profile.lengthUnit);
	let saving = $state(false);

	const latestOf = (kind: (typeof MEASUREMENTS)[number]) =>
		profile.latest.find((entry) => entry.kind === kind) ?? null;

	const dateText = (date: string) =>
		new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
</script>

<SettingsSection
	title="Measurements"
	description="Hold these against a brand's size chart when you shop. New ones keep the old ones as history."
>
	<div class="grid gap-6">
		<form
			bind:this={unitForm}
			method="POST"
			action="?/unit"
			use:enhance={() =>
				async ({ result, update }) => {
					if (result.type !== 'success') toast.error('The unit did not change. Try again.');
					await update({ reset: false });
				}}
		>
			<input type="hidden" name="lengthUnit" value={pickedUnit} />
			<ToggleGroup.Root
				type="single"
				variant="outline"
				spacing={1}
				bind:value={
					() => pickedUnit,
					(next) => {
						if (next !== 'cm' && next !== 'in') return;
						pickedUnit = next;
						queueMicrotask(() => unitForm?.requestSubmit());
					}
				}
				aria-label="Unit"
				class={cn(segmentRow(2), 'md:max-w-56')}
			>
				{#each LENGTH_UNITS as each (each)}
					<ToggleGroup.Item value={each} class={SEGMENT}>
						{each === 'cm' ? 'Centimeters' : 'Inches'}
					</ToggleGroup.Item>
				{/each}
			</ToggleGroup.Root>
		</form>

		<form
			method="POST"
			action="?/measure"
			class={cn('grid gap-4', TOUCH_CONTROLS)}
			use:enhance={() => {
				saving = true;
				return async ({ result, update }) => {
					saving = false;
					if (result.type === 'success') toast.success('Measurements saved');
					await update();
				};
			}}
		>
			<input type="hidden" name="unit" value={unit} />
			<Field.Group class="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3">
				{#each MEASUREMENTS as kind (kind)}
					{@const name = measurementField(kind)}
					{@const latest = latestOf(kind)}
					<Field.Field data-invalid={issues[name] ? true : undefined} class={FIELD}>
						<Field.Label for="measure-{kind}" class={INVALID_LABEL}>
							{MEASUREMENT_LABELS[kind]}
						</Field.Label>
						<InputGroup.Root>
							<InputGroup.Input
								id="measure-{kind}"
								{name}
								inputmode="decimal"
								autocomplete="off"
								placeholder={latest ? String(fromCm(latest.valueCm, unit)) : ''}
								value={values[name] ?? ''}
								aria-invalid={issues[name] ? true : undefined}
							/>
							<InputGroup.Addon align="inline-end">
								<InputGroup.Text>{unit}</InputGroup.Text>
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if latest}
							<Field.Description class="text-xs">
								{formatLength(latest.valueCm, unit)} on {dateText(latest.measuredOn)}
							</Field.Description>
						{/if}
						{#if issues[name]}<Field.Error>{issues[name]}</Field.Error>{/if}
					</Field.Field>
				{/each}
			</Field.Group>
			<div class="flex flex-wrap items-end gap-3">
				<Field.Field
					data-invalid={issues.measuredOn ? true : undefined}
					class={cn(FIELD, 'w-auto min-w-40')}
				>
					<Field.Label for="measure-date" class={INVALID_LABEL}>Measured on</Field.Label>
					<Input
						id="measure-date"
						name="measuredOn"
						type="date"
						value={values.measuredOn ?? today()}
						aria-invalid={issues.measuredOn ? true : undefined}
					/>
					{#if issues.measuredOn}<Field.Error>{issues.measuredOn}</Field.Error>{/if}
				</Field.Field>
				<Button type="submit" class="h-11 md:h-9" disabled={saving}>Save measurements</Button>
			</div>
			{#if issues._form}<p class="text-sm text-destructive">{issues._form}</p>{/if}
			<p class="text-xs text-muted-foreground">
				Fill in only what you measured. The empty fields keep their last value.
			</p>
		</form>
	</div>
</SettingsSection>
