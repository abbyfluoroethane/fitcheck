<script lang="ts">
	// The static MCP token: its state, make a new one, remove it. A new token shows one time.
	// The setup wizard and the settings screen both use it, with their own action addresses.
	import { enhance } from '$app/forms';
	import CircleAlertIcon from '@lucide/svelte/icons/circle-alert';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import type { SubmitFunction } from '$app/forms';
	import { toast } from 'svelte-sonner';
	import * as Alert from '../ui/alert';
	import * as AlertDialog from '../ui/alert-dialog';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as Field from '../ui/field';
	import { Spinner } from '../ui/spinner';
	import type { SetupFormResult } from '../../setup/form';
	import { tokenState, type SettingInfo } from '../../setup/settings';
	import CopyField from './copy-field.svelte';
	import EnvValue from './env-value.svelte';
	import { TOUCH } from './look';

	let {
		token,
		result,
		actionPrefix
	}: {
		token: SettingInfo;
		result: SetupFormResult | null;
		/** The start of the action address, for example "?/" or "?step=connector&/". */
		actionPrefix: string;
	} = $props();

	const mine = $derived(result?.step === 'connector' ? result : null);
	let pending = $state<'make' | 'remove' | null>(null);
	let confirmOpen = $state(false);
	let removeForm = $state<HTMLFormElement | null>(null);

	const submit =
		(kind: 'make' | 'remove'): SubmitFunction =>
		() => {
			pending = kind;
			return async ({ result: outcome, update }) => {
				await update({ reset: false });
				pending = null;
				if (outcome.type !== 'success') return;
				toast.success(kind === 'make' ? 'Made a new static token' : 'Removed the static token');
			};
		};
</script>

{#if token.source === 'env'}
	<EnvValue label="Static token" name="MCP_API_TOKEN" value={null} />
{:else}
	<div class="flex flex-col gap-4">
		<Field.Field orientation="horizontal" class="items-start justify-between">
			<Field.Content>
				<Field.Title class="text-sm">Static token</Field.Title>
				<Field.Description>{tokenState(token)}</Field.Description>
			</Field.Content>
			{#if token.saved}<Badge variant="secondary" class="w-auto!">Saved</Badge>{/if}
		</Field.Field>

		{#if mine?.newToken}
			<CopyField label="New static token" value={mine.newToken} />
			<Alert.Root>
				<TriangleAlertIcon />
				<Alert.Title>Copy it now</Alert.Title>
				<Alert.Description>fitcheck does not show this token again.</Alert.Description>
			</Alert.Root>
		{/if}
		{#if mine?.error}
			<Alert.Root variant="destructive">
				<CircleAlertIcon />
				<Alert.Title>The token did not change</Alert.Title>
				<Alert.Description>{mine.error}</Alert.Description>
			</Alert.Root>
		{/if}

		<div class="flex flex-wrap gap-2">
			<form method="POST" action="{actionPrefix}generateMcpToken" use:enhance={submit('make')}>
				<Button type="submit" variant="outline" class={TOUCH} disabled={pending !== null}>
					{#if pending === 'make'}<Spinner data-icon="inline-start" />{/if}
					{token.saved ? 'Make a new token' : 'Make a token'}
				</Button>
			</form>
			{#if token.saved}
				<form
					method="POST"
					action="{actionPrefix}removeMcpToken"
					use:enhance={submit('remove')}
					bind:this={removeForm}
				>
					<AlertDialog.Root bind:open={confirmOpen}>
						<AlertDialog.Trigger>
							{#snippet child({ props })}
								<Button
									{...props}
									type="button"
									variant="ghost"
									class={TOUCH}
									disabled={pending !== null}
								>
									{#if pending === 'remove'}<Spinner data-icon="inline-start" />{/if}
									Remove
								</Button>
							{/snippet}
						</AlertDialog.Trigger>
						<AlertDialog.Content>
							<AlertDialog.Header>
								<AlertDialog.Title>Remove the static token?</AlertDialog.Title>
								<AlertDialog.Description>
									A client that uses it can no longer reach fitcheck. Claude with OAuth keeps
									working.
								</AlertDialog.Description>
							</AlertDialog.Header>
							<AlertDialog.Footer>
								<AlertDialog.Cancel type="button">Cancel</AlertDialog.Cancel>
								<AlertDialog.Action
									variant="destructive"
									onclick={() => {
										confirmOpen = false;
										removeForm?.requestSubmit();
									}}
								>
									Remove
								</AlertDialog.Action>
							</AlertDialog.Footer>
						</AlertDialog.Content>
					</AlertDialog.Root>
				</form>
			{/if}
		</div>
	</div>
{/if}
