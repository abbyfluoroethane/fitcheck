<script lang="ts">
	// The login settings. Each row shows the value, where it comes from and a link to its step.
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import * as Item from '../ui/item';
	import { loginRows, sourceLabel, type LoginRowsInput } from '../../setup/settings';
	import { stepUrl } from '../../setup/steps';

	let { input }: { input: LoginRowsInput } = $props();

	const rows = $derived(loginRows(input));
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Login</Card.Title>
		<Card.Description>How you sign in with Pocket ID.</Card.Description>
	</Card.Header>
	<Card.Content>
		<Item.Group class="gap-0 rounded-lg border">
			{#each rows as row, index (row.id)}
				{#if index > 0}<Item.Separator class="my-0" />{/if}
				<Item.Root size="sm" class="flex-nowrap rounded-none">
					<Item.Content class="min-w-0">
						<Item.Title class="flex flex-wrap items-center gap-2">
							{row.label}
							<Badge variant={row.source === 'default' ? 'outline' : 'secondary'}>
								{sourceLabel(row.source)}
							</Badge>
						</Item.Title>
						<Item.Description class="truncate">{row.value}</Item.Description>
					</Item.Content>
					<Item.Actions>
						<Button
							variant="outline"
							size="sm"
							href={stepUrl(row.step)}
							aria-label="Change the {row.label.toLowerCase()}"
						>
							Change
						</Button>
					</Item.Actions>
				</Item.Root>
			{/each}
		</Item.Group>
	</Card.Content>
</Card.Root>
