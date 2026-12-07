<script lang="ts">
	// A secret setting. After it is saved, the page never shows it again: it shows "saved" and a
	// field to replace it. An env var setting shows as read-only.
	import { inputClass } from '#lib/components/item/styles.ts';
	import type { SettingView } from '#lib/server/setup.ts';
	import EnvValue from './EnvValue.svelte';

	interface Props {
		label: string;
		/** The form field name. */
		name: string;
		/** The env var name. */
		envName: string;
		setting: SettingView;
		error?: string;
	}
	let { label, name, envName, setting, error }: Props = $props();
	let replacing = $state(false);
</script>

{#if setting.source === 'env'}
	<EnvValue {label} name={envName} value={null} />
{:else}
	<div class="flex flex-col gap-1.5">
		<label for={name} class="fk-label">{label}</label>
		{#if setting.saved && !replacing}
			<div class="flex min-h-12 items-center justify-between gap-3 border border-input px-3">
				<span class="text-base">Saved</span>
				<button
					type="button"
					class="fk-label text-primary underline"
					onclick={() => (replacing = true)}
				>
					Replace
				</button>
			</div>
			<noscript>
				<input
					id={name}
					{name}
					type="password"
					autocomplete="off"
					class={inputClass}
					placeholder="Leave empty to keep the saved value"
				/>
			</noscript>
		{:else}
			<input
				id={name}
				{name}
				type="password"
				autocomplete="off"
				class={inputClass}
				placeholder={setting.saved ? 'Leave empty to keep the saved value' : ''}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? `${name}-error` : undefined}
			/>
		{/if}
		{#if error}<p class="fk-small text-destructive" role="alert" id="{name}-error">{error}</p>{/if}
	</div>
{/if}
