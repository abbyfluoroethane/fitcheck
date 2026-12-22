<script lang="ts">
	// The Locations group of the sidebar: each live location with its item count. A row opens the
	// closet showing that location. Hidden in icon mode: the switcher above stays.
	import type { NavLocation } from '../../shell/nav';
	import * as Sidebar from '../ui/sidebar';

	let {
		locations,
		activeId
	}: {
		locations: NavLocation[];
		/** The location of the current closet address, when it shows exactly one. */
		activeId: string | null;
	} = $props();
</script>

<Sidebar.Group class="group-data-[collapsible=icon]:hidden">
	<Sidebar.GroupLabel>Locations</Sidebar.GroupLabel>
	<Sidebar.Menu>
		{#each locations as location (location.id)}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					isActive={activeId === location.id}
					class="h-10 text-sm md:h-8 data-active:font-semibold"
				>
					{#snippet child({ props })}
						<a href={location.href} {...props}>
							<span class="truncate">{location.name}</span>
							<span class="ms-auto ps-1 text-xs text-muted-foreground tabular-nums">
								{location.count}
							</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		{/each}
	</Sidebar.Menu>
</Sidebar.Group>
