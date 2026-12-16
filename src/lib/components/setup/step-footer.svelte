<script lang="ts">
	// The foot of a step card: Back at the left, the main button of the step at the right.
	// The main button submits the form around the card content.
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import { Spinner } from '../ui/spinner';
	import { actionUrl, previousStep, stepUrl, type SetupStepId } from '../../setup/steps';
	import { TOUCH } from './look';

	let {
		step,
		action,
		label = 'Next',
		disabled = false,
		pending = false
	}: {
		step: SetupStepId;
		/** The form action of the main button, for example "saveIssuer". */
		action: string;
		label?: string;
		disabled?: boolean;
		/** True while the form of the main button is sent. */
		pending?: boolean;
	} = $props();

	const back = $derived(previousStep(step));
</script>

<Card.Footer class="justify-between gap-2 border-t">
	{#if back}
		<Button variant="outline" href={stepUrl(back)} class={TOUCH}>
			<ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
			Back
		</Button>
	{:else}
		<span></span>
	{/if}
	<Button
		type="submit"
		formaction={actionUrl(step, action)}
		disabled={disabled || pending}
		class={TOUCH}
	>
		{label}
		{#if pending}
			<Spinner data-icon="inline-end" />
		{:else}
			<ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
		{/if}
	</Button>
</Card.Footer>
