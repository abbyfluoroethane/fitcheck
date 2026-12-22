<script lang="ts">
	// One closet of the sidebar: a location as a link, with its categories and their counts under
	// it. Built like the nav item of the sidebar-07 block. The row is a link, so its chevron is a
	// separate button (Sidebar.MenuAction). With two or more closets the row also has the item
	// count, the "You are here" marker and a menu with "I'm here", like the project menu of the
	// block.
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import MapPinOffIcon from '@lucide/svelte/icons/map-pin-off';
	import ShirtIcon from '@lucide/svelte/icons/shirt';
	import type { Category } from '../../shared/types';
	import type { NavCloset } from '../../shell/nav';
	import * as Collapsible from '../ui/collapsible';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import * as Sidebar from '../ui/sidebar';
	import { useSidebar } from '../ui/sidebar';

	let {
		closet,
		many,
		open,
		onOpenChange,
		isActive,
		activeCategory,
		busy = false,
		onHere
	}: {
		closet: NavCloset;
		/** True with two or more closets: the row shows its count, its marker and its menu. */
		many: boolean;
		open: boolean;
		onOpenChange: (open: boolean) => void;
		/** True when the screen shows this closet and none of its categories. */
		isActive: boolean;
		/** The category of this closet that the screen shows, or null. */
		activeCategory: Category | null;
		/** True while a change of the current location is on its way. */
		busy?: boolean;
		/** The owner picked "I'm here" (true) or "I'm not here" (false). */
		onHere: (here: boolean) => void;
	} = $props();

	const sidebar = useSidebar();
	const hasCategories = $derived(closet.categories.length > 0);

	// A row is 40 px on a phone (the sheet) and 32 px from md:. Text is text-sm.
	const ROW = 'h-10 text-sm md:h-8 data-active:font-semibold';
	const SUB_ROW = 'h-10 text-sm md:h-7 data-active:font-semibold';
	// A button at the end of the row: 40 px on a phone, 20 px from md:.
	const ACTION = 'max-md:top-0! max-md:size-10 max-md:w-10';
	// The menu button is next to the chevron. On a phone and on a touch screen it always shows.
	// With a mouse it takes the place of the count while the pointer or the focus is on the row,
	// and while its menu is open.
	const SWAP = 'md:pointer-fine:transition-opacity';
	const MENU = [
		ACTION,
		SWAP,
		'right-7 max-md:right-10 md:pointer-fine:opacity-0',
		'md:pointer-fine:group-hover/row:opacity-100 md:pointer-fine:group-has-focus-visible/row:opacity-100',
		'md:pointer-fine:aria-expanded:opacity-100'
	];
	const COUNT = [
		'ms-auto ps-1 text-xs font-normal text-muted-foreground tabular-nums',
		SWAP,
		'md:pointer-coarse:hidden',
		'md:pointer-fine:group-hover/row:opacity-0 md:pointer-fine:group-has-focus-visible/row:opacity-0',
		'md:pointer-fine:group-has-[[data-closet-menu][aria-expanded=true]]/row:opacity-0'
	];
	const MENU_ITEM = 'min-h-10 text-sm md:min-h-8';
</script>

<Collapsible.Root bind:open={() => open, onOpenChange} class="group/collapsible">
	{#snippet child({ props })}
		<Sidebar.MenuItem {...props}>
			<!-- The row: the link and its buttons. The buttons sit on the end of the link. -->
			<div class="group/row relative">
				<Sidebar.MenuButton
					tooltipContent={closet.isHere ? `${closet.name}. You are here` : closet.name}
					{isActive}
					class={[ROW, 'relative', many && 'max-md:pr-20!']}
				>
					{#snippet child({ props })}
						<a href={closet.href} {...props}>
							<ShirtIcon />
							<span class="truncate">{closet.name}</span>
							{#if closet.isHere}
								<MapPinIcon
									class="size-3.5! fill-sidebar-ring/25 text-sidebar-ring group-data-[collapsible=icon]:hidden"
									aria-hidden="true"
								/>
								<span class="sr-only">, you are here</span>
								<!-- In icon mode a dot on the icon is the marker. -->
								<span
									class="absolute top-1 right-1 hidden size-2 rounded-full bg-sidebar-ring ring-2 ring-sidebar group-data-[collapsible=icon]:block"
									aria-hidden="true"
								></span>
							{/if}
							{#if many}
								<span class={COUNT}>
									<span class="sr-only">, </span>{closet.count}<span class="sr-only"> items</span>
								</span>
							{/if}
						</a>
					{/snippet}
				</Sidebar.MenuButton>
				{#if many}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Sidebar.MenuAction class={MENU} data-closet-menu {...props}>
									<EllipsisIcon />
									<span class="sr-only">More for {closet.name}</span>
								</Sidebar.MenuAction>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content
							class="w-56 rounded-lg"
							side={sidebar.isMobile ? 'bottom' : 'right'}
							align={sidebar.isMobile ? 'end' : 'start'}
							sideOffset={4}
						>
							{#if closet.isHere}
								<DropdownMenu.Item class={MENU_ITEM} disabled={busy} onSelect={() => onHere(false)}>
									<MapPinOffIcon />
									I'm not here
								</DropdownMenu.Item>
							{:else}
								<DropdownMenu.Item class={MENU_ITEM} disabled={busy} onSelect={() => onHere(true)}>
									<MapPinIcon />
									I'm here
								</DropdownMenu.Item>
							{/if}
							<DropdownMenu.Separator />
							<p class="px-2 py-1.5 text-xs text-muted-foreground">
								Claude styles you from the clothes where you are. New items go there too.
							</p>
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				{/if}
				{#if hasCategories}
					<Collapsible.Trigger>
						{#snippet child({ props })}
							<Sidebar.MenuAction class="{ACTION} max-md:right-0" {...props}>
								<ChevronRightIcon
									class="transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
								/>
								<span class="sr-only">
									{many
										? `Show or hide the categories of ${closet.name}`
										: 'Show or hide the categories'}
								</span>
							</Sidebar.MenuAction>
						{/snippet}
					</Collapsible.Trigger>
				{/if}
			</div>
			{#if hasCategories}
				<Collapsible.Content>
					<Sidebar.MenuSub>
						{#each closet.categories as item (item.category)}
							<Sidebar.MenuSubItem>
								<Sidebar.MenuSubButton isActive={activeCategory === item.category} class={SUB_ROW}>
									{#snippet child({ props })}
										<a href={item.href} {...props}>
											<span class="truncate">{item.label}</span>
											<span class="ms-auto ps-1 text-xs text-muted-foreground tabular-nums">
												{item.count}
											</span>
										</a>
									{/snippet}
								</Sidebar.MenuSubButton>
							</Sidebar.MenuSubItem>
						{/each}
					</Sidebar.MenuSub>
				</Collapsible.Content>
			{/if}
		</Sidebar.MenuItem>
	{/snippet}
</Collapsible.Root>
