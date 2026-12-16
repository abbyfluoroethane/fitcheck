<script lang="ts">
	// The signed-in user and the sign-out button.
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import * as Avatar from '../ui/avatar';
	import { Button } from '../ui/button';
	import { TOUCH } from '../setup/look';
	import type { SessionUser } from '../../server/auth';
	import { initials } from '../../shell/nav';
	import SettingsSection from './settings-section.svelte';

	let { user, isAdmin }: { user: SessionUser | null; isAdmin: boolean } = $props();
</script>

<SettingsSection title="Account">
	<div class="flex items-center gap-3">
		<Avatar.Root class="size-11 md:size-10">
			<Avatar.Fallback class="text-sm">{initials(user?.name ?? '')}</Avatar.Fallback>
		</Avatar.Root>
		<div class="flex min-w-0 flex-1 flex-col">
			<p class="truncate font-medium">{user?.name ?? 'Not signed in'}</p>
			<p class="truncate text-xs text-muted-foreground">
				{#if user?.email}{user.email} ·
				{/if}{isAdmin ? 'Admin' : 'Your own closet only'}
			</p>
		</div>
		<form method="POST" action="/auth/logout">
			<Button type="submit" variant="outline" class={TOUCH}>
				<LogOutIcon data-icon="inline-start" aria-hidden="true" />
				Sign out
			</Button>
		</form>
	</div>
</SettingsSection>
