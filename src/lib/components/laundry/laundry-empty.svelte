<script lang="ts">
	// The empty state of the laundry screen: nothing is dirty.
	import WashingMachineIcon from '@lucide/svelte/icons/washing-machine';
	import { CLOSET_PATH } from '../../closet/filters';
	import { Button } from '../ui/button';
	import * as Empty from '../ui/empty';
</script>

<Empty.Root class="flex-none py-12">
	<Empty.Header>
		<Empty.Media variant="icon">
			<WashingMachineIcon />
		</Empty.Media>
		<Empty.Title>No laundry</Empty.Title>
		<Empty.Description>
			Every item is clean. When you wear one, mark it dirty on its screen or in the closet, and it
			shows here.
		</Empty.Description>
	</Empty.Header>
	<Empty.Content>
		<Button variant="outline" size="lg" class="h-11 text-sm md:h-9" href={CLOSET_PATH}>
			Open closet
		</Button>
	</Empty.Content>
</Empty.Root>
