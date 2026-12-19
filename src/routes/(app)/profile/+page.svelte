<script lang="ts">
	// The profile screen: measurements, their history, and the current sizes. Private to the user.
	import CurrentSizesCard from '#lib/components/profile/current-sizes-card.svelte';
	import MeasurementHistory from '#lib/components/profile/measurement-history.svelte';
	import MeasurementsCard from '#lib/components/profile/measurements-card.svelte';
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import { Separator } from '#lib/components/ui/separator/index.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const failed = (action: string) =>
		form && 'issues' in form && form.action === action
			? {
					issues: form.issues as Record<string, string>,
					values: ('values' in form ? form.values : {}) as Record<string, string>
				}
			: { issues: {}, values: {} };
</script>

<Page width="narrow">
	<PageHeader title="Profile" description="Private to you" />
	<div class="flex flex-col gap-7 md:gap-6">
		<CurrentSizesCard profile={data.profile} counts={data.counts} {...failed('sizes')} />
		<Separator class="md:hidden" />
		<MeasurementsCard profile={data.profile} {...failed('measure')} />
		<Separator class="md:hidden" />
		<MeasurementHistory profile={data.profile} />
	</div>
</Page>
