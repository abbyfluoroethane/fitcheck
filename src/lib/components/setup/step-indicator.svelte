<script lang="ts">
	// Where the visitor is in the wizard. On a wide screen: a row of the seven numbered steps.
	// On a phone: "Step 3 of 7", the step title and a progress bar.
	// A done step shows a check. When setup is complete, each step is a link.
	// The current step has the look of a selected choice (SELECTED in shared/selected.ts).
	import CheckIcon from '@lucide/svelte/icons/check';
	import { Progress } from '../ui/progress';
	import { cn } from '../../utils';
	import { isStepDone, type SetupProgress } from '../../setup/progress';
	import { SETUP_STEPS, stepIndex, stepUrl } from '../../setup/steps';
	import { GROUP_LABEL } from './look';

	let { progress }: { progress: SetupProgress } = $props();

	const complete = $derived(progress.complete);
	const current = $derived(stepIndex(progress.current));
	const total = SETUP_STEPS.length;
</script>

<nav aria-label="Setup steps">
	<div class="flex flex-col gap-2 sm:hidden">
		<p class={cn(GROUP_LABEL, 'tabular-nums')}>Step {current + 1} of {total}</p>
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
						'group flex min-h-11 flex-col items-center gap-1.5 rounded-md text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
						active ? 'font-semibold text-foreground' : 'text-muted-foreground'
					)}
				>
					<span
						class={cn(
							'flex size-8 items-center justify-center rounded-full border bg-card text-xs font-medium tabular-nums transition-colors',
							active && 'border-ring bg-accent font-semibold text-accent-foreground',
							!active && done && 'text-foreground',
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
