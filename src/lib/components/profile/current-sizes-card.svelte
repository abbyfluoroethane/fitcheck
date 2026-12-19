<script lang="ts">
	// The size that fits now in each size system. A guideline: it sets the inferred fit status of
	// the variants in that system. A fit status set by hand stays. The bra size is the current size
	// of the bra system.
	import { enhance } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import { sizeField } from '../../profile/form';
	import { CURRENT_SIZE_SYSTEMS } from '../../shared/fit-status';
	import { SIZE_SYSTEM_LABELS, sizeValues } from '../../shared/sizes';
	import type { Profile } from '../../shared/profile';
	import { FIELD, INVALID_LABEL, TOUCH_CONTROLS } from '../../item-form/look';
	import { cn } from '../../utils';
	import SettingsSection from '../settings/settings-section.svelte';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as NativeSelect from '../ui/native-select';

	let {
		profile,
		counts,
		issues = {},
		values = {}
	}: {
		profile: Profile;
		/** Variants that are wearable now and outgrown, by fit status. */
		counts: { wearable: number; outgrown: number };
		issues?: Record<string, string>;
		values?: Record<string, string>;
	} = $props();

	let saving = $state(false);

	const currentOf = (system: string) =>
		profile.currentSizes.find((entry) => entry.sizeSystem === system)?.size ?? '';

	const HINTS: Partial<Record<string, string>> = {
		waist: 'The waist, for example 32. The inseam does not count.',
		bra: 'Band and cup, for example 38DD.'
	};
</script>

<SettingsSection
	title="Current sizes"
	description="The size that fits you now in each system you wear. A guideline: brands vary, so it only sets the fit that the closet infers. A fit you set by hand stays."
>
	<form
		method="POST"
		action="?/sizes"
		class={cn('grid gap-4', TOUCH_CONTROLS)}
		use:enhance={() => {
			saving = true;
			return async ({ result, update }) => {
				saving = false;
				if (result.type === 'success') {
					const refitted = (result.data?.refitted as number | undefined) ?? 0;
					toast.success(
						refitted > 0
							? `Sizes saved. The fit of ${refitted} ${refitted === 1 ? 'item' : 'items'} changed.`
							: 'Sizes saved'
					);
				}
				await update({ reset: false });
			};
		}}
	>
		<Field.Group class="grid gap-x-3 gap-y-4 sm:grid-cols-2">
			{#each CURRENT_SIZE_SYSTEMS as system (system)}
				{@const name = sizeField(system)}
				{@const list = sizeValues(system)}
				{@const value = values[name] ?? currentOf(system)}
				<Field.Field data-invalid={issues[name] ? true : undefined} class={FIELD}>
					<Field.Label for="size-{system}" class={INVALID_LABEL}>
						{SIZE_SYSTEM_LABELS[system]}
					</Field.Label>
					{#if list.length > 0}
						<NativeSelect.Root id="size-{system}" {name} {value} class="w-full">
							<NativeSelect.Option value="">Not set</NativeSelect.Option>
							{#each list as size (size)}
								<NativeSelect.Option value={size}>{size}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					{:else}
						<Input
							id="size-{system}"
							{name}
							{value}
							autocomplete="off"
							placeholder="Not set"
							aria-invalid={issues[name] ? true : undefined}
						/>
					{/if}
					{#if HINTS[system]}<Field.Description class="text-xs">
							{HINTS[system]}
						</Field.Description>{/if}
					{#if issues[name]}<Field.Error>{issues[name]}</Field.Error>{/if}
				</Field.Field>
			{/each}
		</Field.Group>
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
			<Button type="submit" class="h-11 md:h-9" disabled={saving}>Save sizes</Button>
			<p class="text-xs text-muted-foreground tabular-nums">
				{counts.wearable} wearable now · {counts.outgrown} outgrown
			</p>
		</div>
	</form>
</SettingsSection>
