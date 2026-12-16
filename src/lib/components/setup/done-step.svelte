<script lang="ts">
	import { enhance } from '$app/forms';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import * as Alert from '../ui/alert';
	import { Button } from '../ui/button';
	import * as Card from '../ui/card';
	import { Spinner } from '../ui/spinner';
	import { ADD_PATH, SETTINGS_PATH } from '../../shell/nav';
	import type { SetupFormResult } from '../../setup/form';
	import { actionUrl, stepUrl } from '../../setup/steps';
	import StepHeader from './step-header.svelte';
	import { TOUCH } from './look';

	let { complete, result }: { complete: boolean; result: SetupFormResult | null } = $props();

	const error = $derived(result?.step === 'done' ? result.error : undefined);
	let pending = $state(false);
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	{#if complete}
		<Card.Header class="gap-1.5">
			<h1 class="font-heading text-3xl font-semibold tracking-tight text-balance">
				fitcheck is set up
			</h1>
			<Card.Description class="text-sm">
				You can change each setting later in Settings.
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<Alert.Root>
				<CircleCheckIcon />
				<Alert.Title>Setup is complete</Alert.Title>
				<Alert.Description>
					The setup link no longer works. Only the owner can sign in.
				</Alert.Description>
			</Alert.Root>
		</Card.Content>
		<Card.Footer class="flex-wrap justify-between gap-2 border-t">
			<Button variant="outline" href={SETTINGS_PATH} class={TOUCH}>Open settings</Button>
			<Button href={ADD_PATH} class={TOUCH}>
				<PlusIcon data-icon="inline-start" aria-hidden="true" />
				Add your first item
			</Button>
		</Card.Footer>
	{:else}
		<StepHeader step="done" />
		<form
			method="POST"
			action={actionUrl('done', 'finish')}
			class="contents"
			use:enhance={() => {
				pending = true;
				return async ({ update }) => {
					await update();
					pending = false;
				};
			}}
		>
			<Card.Content class="flex flex-col gap-4">
				<p class="text-sm">
					That is all. Finish setup to open fitcheck. The setup link then stops working, and only
					the owner can sign in.
				</p>
				{#if error}
					<Alert.Root variant="destructive">
						<CircleAlertIcon />
						<Alert.Title>Setup is not complete</Alert.Title>
						<Alert.Description>{error}</Alert.Description>
					</Alert.Root>
				{/if}
			</Card.Content>
			<Card.Footer class="justify-between gap-2 border-t">
				<Button variant="outline" href={stepUrl('connector')} class={TOUCH}>
					<ArrowLeftIcon data-icon="inline-start" aria-hidden="true" />
					Back
				</Button>
				<Button type="submit" disabled={pending} class={TOUCH}>
					{#if pending}<Spinner data-icon="inline-start" />{/if}
					Finish setup
				</Button>
			</Card.Footer>
		</form>
	{/if}
</Card.Root>
