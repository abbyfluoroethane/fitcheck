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
	class="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10"
>
	<div
		class={cn('flex w-full flex-col gap-6', width === 'sm' ? 'max-w-sm' : 'max-w-xl', className)}
	>
		<div class="flex items-center gap-2 self-center font-medium">
			<Brand class="size-6 rounded-md" />
			fitcheck
		</div>
		{@render children()}
	</div>
</div>
