<script lang="ts">
	// The signed-in user and the sign-out button.
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import * as Avatar from '../ui/avatar';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import * as Item from '../ui/item';
	import type { SessionUser } from '../../server/auth';
	import { initials } from '../../shell/nav';

	let { user, isAdmin }: { user: SessionUser | null; isAdmin: boolean } = $props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Account</Card.Title>
		<Card.Description>
			{isAdmin ? 'You are an admin of this fitcheck.' : 'You see only your own closet.'}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<Item.Root variant="outline" size="sm" class="flex-nowrap">
			<Item.Media>
				<Avatar.Root class="size-9 rounded-lg">
					<Avatar.Fallback class="rounded-lg">{initials(user?.name ?? '')}</Avatar.Fallback>
				</Avatar.Root>
			</Item.Media>
			<Item.Content class="min-w-0">
				<Item.Title>{user?.name ?? 'Not signed in'}</Item.Title>
				{#if user?.email}<Item.Description class="truncate">{user.email}</Item.Description>{/if}
			</Item.Content>
			<Item.Actions>
				<form method="POST" action="/auth/logout">
					<Button type="submit" variant="outline" size="sm">
						<LogOutIcon data-icon="inline-start" aria-hidden="true" />
						Sign out
					</Button>
				</form>
			</Item.Actions>
		</Item.Root>
	</Card.Content>
</Card.Root>
