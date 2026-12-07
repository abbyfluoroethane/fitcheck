<script lang="ts">
	// Back and next at the bottom of a step. Next submits the form of the step.
	import { resolve } from '$app/paths';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import { primaryButtonClass, quietButtonClass } from '#lib/components/item/styles.ts';
	import { actionUrl, previousStep, stepUrl, type SetupStepId } from '#lib/setup/steps.ts';

	interface Props {
		step: SetupStepId;
		/** The name of the form action of the next button, for example "saveIssuer". */
		action: string;
		nextLabel?: string;
		/** The step that a skip link opens, for a step that can be skipped. */
		skipTo?: SetupStepId;
		disabled?: boolean;
	}
	let { step, action, nextLabel = 'Next', skipTo, disabled = false }: Props = $props();

	const back = $derived(previousStep(step));
</script>

<div class="mt-2 flex flex-col gap-3">
	<div class="flex items-center justify-between gap-3">
		{#if back}
			<a href={resolve(stepUrl(back))} class="{quietButtonClass} no-underline">
				<ArrowLeft class="size-5" aria-hidden="true" /> Back
			</a>
		{:else}
			<span></span>
		{/if}
		<button
			type="submit"
			formaction={actionUrl(step, action)}
			class={primaryButtonClass}
			{disabled}
		>
			{nextLabel}
			<ArrowRight class="size-5" aria-hidden="true" />
		</button>
	</div>
	{#if skipTo}
		<a href={resolve(stepUrl(skipTo))} class="fk-small self-end text-muted-foreground underline">
			Skip this step
		</a>
	{/if}
</div>
