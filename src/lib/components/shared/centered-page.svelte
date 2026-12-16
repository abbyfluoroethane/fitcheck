<script lang="ts">
	// A screen with no sidebar: the app name over one column in the middle. For the login, the
	// setup wizard and the errors of a visitor who is not signed in.
	import type { Snippet } from 'svelte';
	import { cn } from '../../utils';
	import Brand from './brand.svelte';

	let {
		children,
		width = 'sm',
		class: className
	}: {
		children: Snippet;
		/** 'sm' for a login card. 'lg' for a wizard step. */
		width?: 'sm' | 'lg';
		class?: string;
	} = $props();
</script>

<div
	data-slot="centered-page"
	class="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 pt-[max(env(safe-area-inset-top),1.5rem)] pb-[max(env(safe-area-inset-bottom),1.5rem)] md:p-10"
>
	<div
		class={cn('flex w-full flex-col gap-8', width === 'sm' ? 'max-w-sm' : 'max-w-xl', className)}
	>
		<a
			href="/"
			class="self-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
		>
			<Brand wordmark size="lg" />
		</a>
		{@render children()}
	</div>
</div>
