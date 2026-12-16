<script lang="ts">
	// A secret setting. The browser never gets the saved value. After a save the field shows
	// "Saved" and stays empty. Type a new value to replace it.
	import { Badge } from '../ui/badge';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import type { SettingInfo } from '../../setup/settings';
	import EnvValue from './env-value.svelte';
	import { FIELD } from './look';

	let {
		label,
		name,
		envName,
		setting,
		error
	}: {
		label: string;
		/** The form field name. */
		name: string;
		/** The env var name. */
		envName: string;
		setting: SettingInfo;
		error?: string;
	} = $props();

	const id = $props.id();
</script>

{#if setting.source === 'env'}
	<EnvValue {label} name={envName} value={null} />
{:else}
	<Field.Field data-invalid={error ? true : undefined}>
		<div class="flex items-center justify-between gap-2">
			<Field.Label for={id} class="text-sm">{label}</Field.Label>
			{#if setting.saved}<Badge variant="secondary">Saved</Badge>{/if}
		</div>
		<Input
			{id}
			{name}
			type="password"
			autocomplete="off"
			class={FIELD}
			placeholder={setting.saved ? 'Leave empty to keep the saved value' : ''}
			aria-invalid={error ? true : undefined}
		/>
		{#if error}<Field.Error>{error}</Field.Error>{/if}
	</Field.Field>
{/if}
