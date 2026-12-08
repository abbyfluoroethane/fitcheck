<script lang="ts">
	// The title of a step card and one line that says what the step is for.
	import * as Card from '../ui/card';
	import { stepOf, type SetupStepId } from '../../setup/steps';

	let { step }: { step: SetupStepId } = $props();

	const entry = $derived(stepOf(step));
</script>

<Card.Header>
	<Card.Title class="text-lg">{entry.title}</Card.Title>
	<Card.Description>{entry.purpose}</Card.Description>
</Card.Header>
