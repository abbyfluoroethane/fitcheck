<script lang="ts">
	// The quick add screen. Work package C owns this file.
	import { Page, PageHeader } from '#lib/components/shared/index.ts';
	import type { PageProps } from './$types';
	import QuickAddForm from '#lib/components/add/quick-add-form.svelte';

	let { data, form }: PageProps = $props();
	const failed = $derived(form && 'issues' in form ? form : null);
</script>

<Page width="narrow">
	<PageHeader title="Add item" />
	<QuickAddForm
		categorySections={data.categorySections}
		fieldValues={data.fieldValues}
		tags={data.tags}
		defaults={data.defaults}
		locations={data.locations}
		issues={failed?.issues}
		values={failed?.values}
	/>
</Page>
