<script lang="ts">
	// The app shell. Work package D owns this file.
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import AppHeader from '#lib/components/shell/AppHeader.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>fitcheck</title>
</svelte:head>

<div class="min-h-dvh bg-background text-foreground">
	<AppHeader user={data.user} setupComplete={data.setupComplete} />
	{@render children()}
</div>
