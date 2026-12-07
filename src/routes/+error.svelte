<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
</script>

<svelte:head>
	<title>{page.status} - fitcheck</title>
</svelte:head>

<main class="fk-enter-children grid gap-3 px-4 py-8 md:px-8">
	<h1 class="fk-title">{page.status}</h1>
	<p class="fk-muted">{page.error?.message ?? 'Something went wrong.'}</p>
	<p><a href={resolve('/')} class="underline">Back to the grid</a></p>
</main>
