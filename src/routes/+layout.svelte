<script lang="ts">
	// The root layout: the styles, the color mode, the navigation bar and the toasts. The app shell with the sidebar
	// is in (app)/+layout.svelte. The screens outside (app) have no sidebar.
	import '../app.css';
	import { page } from '$app/state';
	import { ModeWatcher } from 'mode-watcher';
	import favicon from '#lib/assets/favicon.svg';
	import { NavProgress } from '#lib/components/shell/index.ts';
	import { Toaster } from '#lib/components/ui/sonner/index.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const title = $derived(page.data.title);

	// Toasts sit under the sticky header of the app shell (3.5 rem) and the safe area.
	const TOAST_OFFSET = { top: 'calc(env(safe-area-inset-top) + 4rem)' };
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{title ? `${title} - fitcheck` : 'fitcheck'}</title>
</svelte:head>

<!-- The background colors of the light and the dark theme, for the browser bar. -->
<ModeWatcher themeColors={{ light: '#fcfbfe', dark: '#13121c' }} />
<NavProgress />
<Toaster position="top-center" offset={TOAST_OFFSET} mobileOffset={TOAST_OFFSET} />

{@render children()}
