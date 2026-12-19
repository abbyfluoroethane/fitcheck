<script lang="ts">
	// Every measurement, newest first, with a remove button for a typo.
	import { enhance } from '$app/forms';
	import XIcon from '@lucide/svelte/icons/x';
	import { toast } from 'svelte-sonner';
	import { formatLength, MEASUREMENT_LABELS, type Profile } from '../../shared/profile';
	import SettingsSection from '../settings/settings-section.svelte';
	import { Button } from '../ui/button';

	let { profile }: { profile: Profile } = $props();

	const dateText = (date: string) =>
		new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
			year: 'numeric',
			month: 'short',
			day: 'numeric',
			timeZone: 'UTC'
		});
</script>

<SettingsSection title="History" description="Every measurement, newest first." collapsible>
	{#if profile.history.length === 0}
		<p class="text-sm text-muted-foreground">No measurements yet.</p>
	{:else}
		<ul class="divide-y">
			{#each profile.history as entry (entry.id)}
				<li class="flex items-center justify-between gap-3 py-1.5 text-sm">
					<span class="min-w-0">
						<span class="font-medium">{MEASUREMENT_LABELS[entry.kind]}</span>
						<span class="tabular-nums">{formatLength(entry.valueCm, profile.lengthUnit)}</span>
					</span>
					<span class="flex items-center gap-1 text-muted-foreground tabular-nums">
						{dateText(entry.measuredOn)}
						<form
							method="POST"
							action="?/removeMeasurement"
							use:enhance={() =>
								async ({ result, update }) => {
									if (result.type === 'success') toast.success('Measurement removed');
									else toast.error('The measurement was not removed. Try again.');
									await update();
								}}
						>
							<input type="hidden" name="id" value={entry.id} />
							<Button
								type="submit"
								size="icon-sm"
								variant="ghost"
								class="size-9 md:size-6"
								aria-label="Remove {MEASUREMENT_LABELS[entry.kind]} of {dateText(entry.measuredOn)}"
							>
								<XIcon />
							</Button>
						</form>
					</span>
				</li>
			{/each}
		</ul>
	{/if}
</SettingsSection>
