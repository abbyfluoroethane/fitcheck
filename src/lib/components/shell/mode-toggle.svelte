<script lang="ts">
	// The light, dark or system switch, as a row of the sidebar footer. From the dropdown mode
	// toggle of the shadcn-svelte dark mode docs.
	import CheckIcon from '@lucide/svelte/icons/check';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { resetMode, setMode, userPrefersMode } from 'mode-watcher';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import * as Sidebar from '../ui/sidebar';
	import { useSidebar } from '../ui/sidebar';

	const sidebar = useSidebar();

	const MODES = [
		{ value: 'light', label: 'Light', pick: () => setMode('light') },
		{ value: 'dark', label: 'Dark', pick: () => setMode('dark') },
		{ value: 'system', label: 'System', pick: () => resetMode() }
	] as const;
</script>

<Sidebar.Menu>
	<Sidebar.MenuItem>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Sidebar.MenuButton tooltipContent="Theme" class="h-10 text-sm md:h-8" {...props}>
						<SunIcon class="dark:hidden" />
						<MoonIcon class="hidden dark:block" />
						<span>Theme</span>
					</Sidebar.MenuButton>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content
				class="min-w-40 rounded-lg"
				side={sidebar.isMobile ? 'top' : 'right'}
				align="end"
				sideOffset={4}
			>
				{#each MODES as mode (mode.value)}
					<DropdownMenu.Item onclick={mode.pick}>
						{mode.label}
						{#if userPrefersMode.current === mode.value}
							<CheckIcon class="ms-auto" />
						{/if}
					</DropdownMenu.Item>
				{/each}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Sidebar.MenuItem>
</Sidebar.Menu>
