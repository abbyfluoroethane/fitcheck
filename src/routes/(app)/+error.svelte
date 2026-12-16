<script lang="ts">
	// An error of a screen in the app shell, such as an item that does not exist.
	import { page } from '$app/state';
	import { Page } from '#lib/components/shared/index.ts';
	import ErrorMessage from '#lib/components/shell/error-message.svelte';
</script>

<svelte:head><title>{page.status} - fitcheck</title></svelte:head>

<Page>
	<ErrorMessage class="flex-1" />
</Page>
