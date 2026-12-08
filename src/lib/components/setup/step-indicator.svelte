<script lang="ts">
	// Where the visitor is in the wizard. On a wide screen: a row of the seven numbered steps.
	// On a phone: "Step 3 of 7", the step title and a progress bar.
	// A done step shows a check. When setup is complete, each step is a link.
	import CheckIcon from '@lucide/svelte/icons/check';
	import { Progress } from '../ui/progress';
	import { cn } from '../../utils';
	import { isStepDone, type SetupProgress } from '../../setup/progress';
	import { SETUP_STEPS, stepIndex, stepUrl } from '../../setup/steps';

	let { progress }: { progress: SetupProgress } = $props();

	const complete = $derived(progress.complete);
	const current = $derived(stepIndex(progress.current));
	const total = SETUP_STEPS.length;
</script>

<nav aria-label="Setup steps">
	<div class="flex flex-col gap-2 sm:hidden">
		<div class="flex items-baseline justify-between gap-2 text-sm">
			<span class="font-medium">{SETUP_STEPS[current].title}</span>
			<span class="text-muted-foreground">Step {current + 1} of {total}</span>
		</div>
		<Progress
			class="bg-foreground/10"
			value={current + 1}
			max={total}
			aria-label="Step {current + 1} of {total}"
		/>
	</div>

	<ol class="hidden items-start sm:flex">
		{#each SETUP_STEPS as entry, index (entry.id)}
			{@const done = isStepDone(entry.id, progress)}
			{@const active = index === current}
			<li class="flex flex-1 flex-col items-center gap-1.5 text-center">
				<svelte:element
					this={complete ? 'a' : 'div'}
					href={complete ? stepUrl(entry.id) : undefined}
					aria-current={active ? 'step' : undefined}
					class={cn(
						'group flex flex-col items-center gap-1.5 rounded-md text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
						active ? 'font-medium text-foreground' : 'text-muted-foreground'
					)}
				>
					<span
						class={cn(
							'flex size-7 items-center justify-center rounded-full border text-xs font-medium transition-colors',
							active && 'border-primary bg-primary text-primary-foreground',
							!active && done && 'border-primary text-primary',
							!active && !done && 'bg-card',
							complete && !active && 'group-hover:bg-muted'
						)}
					>
						{#if done && !active}
							<CheckIcon class="size-3.5" aria-hidden="true" />
							<span class="sr-only">Done:</span>
						{:else}
							{index + 1}
						{/if}
					</span>
					<span class="px-0.5 leading-tight text-balance">{entry.title}</span>
				</svelte:element>
			</li>
		{/each}
	</ol>
</nav>
