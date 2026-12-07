<script lang="ts">
	// The app shell. Work package D owns this file.
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>fitcheck</title>
</svelte:head>

{@render children()}
