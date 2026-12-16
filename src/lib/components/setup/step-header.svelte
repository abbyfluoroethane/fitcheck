<script lang="ts">
	// The title of a step card and one line that says what the step is for. The title is the h1
	// of the screen.
	import * as Card from '../ui/card';
	import { stepOf, type SetupStepId } from '../../setup/steps';

	let { step }: { step: SetupStepId } = $props();

	const entry = $derived(stepOf(step));
</script>

<Card.Header class="gap-1.5">
	<h1 class="font-heading text-3xl font-semibold tracking-tight text-balance">{entry.title}</h1>
	<Card.Description class="text-sm">{entry.purpose}</Card.Description>
</Card.Header>
