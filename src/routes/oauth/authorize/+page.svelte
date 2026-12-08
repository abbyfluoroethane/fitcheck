<script lang="ts">
	// The approval page for an MCP client, such as Claude. A plain form, with no use:enhance,
	// because the action sends the browser back to the client. The buttons stay enabled on
	// submit: a disabled submitter can drop its name and value from the post.
	import PlugIcon from '@lucide/svelte/icons/plug';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { FieldGroup, Field, FieldDescription } from '#lib/components/ui/field/index.js';
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<CenteredPage>
	<Card.Root>
		<Card.Header class="text-center">
			<Card.Title class="text-xl">Connect {data.clientName}?</Card.Title>
			<Card.Description>
				It will read and change your closet, and see the photos. After you approve, it goes back to <span
					class="font-medium text-foreground"
				>
					{data.redirectHost}
				</span>.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<form method="POST">
				<FieldGroup>
					<Field>
						<Button type="submit" name="decision" value="approve" size="lg">
							<PlugIcon data-icon="inline-start" aria-hidden="true" />
							Approve
						</Button>
						<Button type="submit" name="decision" value="deny" variant="ghost" size="lg">
							Deny
						</Button>
						<FieldDescription class="text-center">
							You can end the connection at any time in Settings.
						</FieldDescription>
					</Field>
				</FieldGroup>
			</form>
		</Card.Content>
	</Card.Root>
</CenteredPage>
