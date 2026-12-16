<script lang="ts">
	// Light, dark or system. The choice applies at once and mode-watcher keeps it.
	import MonitorIcon from '@lucide/svelte/icons/monitor';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { resetMode, setMode, userPrefersMode } from 'mode-watcher';
	import { SELECTED } from '../shared';
	import * as ToggleGroup from '../ui/toggle-group';
	import { cn } from '../../utils';
	import SettingsSection from './settings-section.svelte';

	const MODES = [
		{ value: 'light', label: 'Light', icon: SunIcon },
		{ value: 'dark', label: 'Dark', icon: MoonIcon },
		{ value: 'system', label: 'System', icon: MonitorIcon }
	] as const;

	// A click on the selected segment gives ''. The theme stays.
	function pick(value: string) {
		if (value === 'light' || value === 'dark') setMode(value);
		else if (value === 'system') resetMode();
	}
</script>

<SettingsSection title="Appearance" description="System follows the setting of this device.">
	<ToggleGroup.Root
		type="single"
		variant="outline"
		value={userPrefersMode.current}
		onValueChange={pick}
		aria-label="Theme"
		class="w-full md:max-w-md"
	>
		{#each MODES as mode (mode.value)}
			<ToggleGroup.Item
				value={mode.value}
				class={cn('h-11 flex-1 gap-1.5 text-sm md:h-9', SELECTED)}
			>
				<mode.icon aria-hidden="true" />
				{mode.label}
			</ToggleGroup.Item>
		{/each}
	</ToggleGroup.Root>
</SettingsSection>
