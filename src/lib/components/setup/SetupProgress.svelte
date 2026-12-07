<script lang="ts">
	// Where the user is in the wizard: "step 3 of 7", the step title and one bar per step.
	// After setup, each bar is a link, so the settings page can open any step.
	import { resolve } from '$app/paths';
	import { SETUP_STEPS, stepIndex, stepUrl, type SetupStepId } from '#lib/setup/steps.ts';

	let { step, complete }: { step: SetupStepId; complete: boolean } = $props();

	const index = $derived(stepIndex(step));
</script>

<div class="flex flex-col gap-2">
	<p class="fk-label text-muted-foreground uppercase">
		{complete ? 'settings' : `step ${index + 1} of ${SETUP_STEPS.length}`}
	</p>
	<ol class="flex gap-1" aria-label="Setup steps">
		{#each SETUP_STEPS as item, i (item.id)}
			<li class="flex-1">
				{#if complete}
					<a
						href={resolve(stepUrl(item.id))}
						class="block py-2"
						aria-label={item.title}
						aria-current={i === index ? 'step' : undefined}
					>
						<span class="block h-1.5 {i === index ? 'bg-primary' : 'bg-muted'}"></span>
					</a>
				{:else}
					<span
						class="block h-1.5 {i <= index ? 'bg-primary' : 'bg-muted'}"
						aria-label="{item.title}{i < index ? ', done' : ''}"
						aria-current={i === index ? 'step' : undefined}
					></span>
				{/if}
			</li>
		{/each}
	</ol>
	<h1 class="fk-title">{SETUP_STEPS[index].title}</h1>
</div>
