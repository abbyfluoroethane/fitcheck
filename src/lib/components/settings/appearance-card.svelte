<script lang="ts">
	// Light, dark or system. The choice applies at once and mode-watcher keeps it.
	import MonitorIcon from '@lucide/svelte/icons/monitor';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { resetMode, setMode, userPrefersMode } from 'mode-watcher';
	import * as Card from '../ui/card';
	import * as ToggleGroup from '../ui/toggle-group';

	const MODES = [
		{ value: 'light', label: 'Light', icon: SunIcon },
		{ value: 'dark', label: 'Dark', icon: MoonIcon },
		{ value: 'system', label: 'System', icon: MonitorIcon }
	] as const;

	function pick(value: string) {
		if (value === 'light' || value === 'dark') setMode(value);
		else if (value === 'system') resetMode();
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Appearance</Card.Title>
		<Card.Description>Pick a theme, or follow the setting of this device.</Card.Description>
	</Card.Header>
	<Card.Content>
		<ToggleGroup.Root
			type="single"
			variant="outline"
			value={userPrefersMode.current}
			onValueChange={pick}
			aria-label="Theme"
			class="w-full sm:w-fit"
		>
			{#each MODES as mode (mode.value)}
				<ToggleGroup.Item value={mode.value} class="flex-1 sm:flex-none sm:px-4">
					<mode.icon data-icon="inline-start" aria-hidden="true" />
					{mode.label}
				</ToggleGroup.Item>
			{/each}
		</ToggleGroup.Root>
	</Card.Content>
</Card.Root>
