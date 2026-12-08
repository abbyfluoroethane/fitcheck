<script lang="ts">
	// The root layout: the styles, the color mode and the toasts. The app shell with the sidebar
	// is in (app)/+layout.svelte. The screens outside (app) have no sidebar.
	import '../app.css';
	import { page } from '$app/state';
	import { ModeWatcher } from 'mode-watcher';
	import favicon from '#lib/assets/favicon.svg';
	import { Toaster } from '#lib/components/ui/sonner/index.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const title = $derived(page.data.title);
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{title ? `${title} - fitcheck` : 'fitcheck'}</title>
</svelte:head>

<!-- The background colors of the light and the dark theme, for the browser bar. -->
<ModeWatcher themeColors={{ light: '#ffffff', dark: '#0a0a0a' }} />
<Toaster position="top-center" />

{@render children()}
