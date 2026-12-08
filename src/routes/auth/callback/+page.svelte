<script lang="ts">
	// The load always redirects or fails, so this page shows only for a moment, if at all.
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import * as Card from '#lib/components/ui/card/index.ts';
	import { Spinner } from '#lib/components/ui/spinner/index.ts';
</script>

<CenteredPage>
	<Card.Root>
		<Card.Header class="text-center">
			<Card.Title class="flex items-center justify-center gap-2 text-xl">
				<Spinner /> Signing in
			</Card.Title>
		</Card.Header>
	</Card.Root>
</CenteredPage>
