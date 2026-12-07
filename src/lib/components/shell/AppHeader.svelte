<script lang="ts">
	import { resolve } from '$app/paths';
	// The top bar: app name, add action, sign out. On a phone the add action is a round-less
	// square button at the bottom right, within reach of a thumb.
	import Plus from '@lucide/svelte/icons/plus';
	import LogOut from '@lucide/svelte/icons/log-out';
	import type { SessionUser } from '#lib/server/auth.ts';

	let { user }: { user: SessionUser | null } = $props();
</script>

<header
	class="flex items-center justify-between gap-4 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] pb-2 md:px-8"
>
	<a href={resolve('/')} class="fk-heading text-foreground no-underline">fitcheck</a>
	<nav class="flex items-center gap-2">
		<a
			href={resolve('/add')}
			class="fk-label hidden min-h-11 items-center gap-1 bg-primary px-4 text-primary-foreground uppercase no-underline md:flex"
		>
			<Plus class="size-4" aria-hidden="true" /> add
		</a>
		{#if user}
			<form method="POST" action="/auth/logout">
				<button
					type="submit"
					class="fk-label flex min-h-11 items-center gap-1 px-2 text-muted-foreground uppercase"
					title={user.name}
				>
					<LogOut class="size-4" aria-hidden="true" />
					sign out
				</button>
			</form>
		{/if}
	</nav>
</header>

<a
	href={resolve('/add')}
	aria-label="Add item"
	class="fixed right-4 bottom-[max(env(safe-area-inset-bottom),1rem)] z-20 flex size-14 items-center justify-center bg-primary text-primary-foreground shadow-lg md:hidden"
>
	<Plus class="size-7" aria-hidden="true" />
</a>
