<script lang="ts">
	// The main entries of the sidebar: Add item, Overview, one closet per location, Laundry,
	// Profile, Settings. From the NavMain of the sidebar-07 block.
	// "I'm here" in the menu of a closet posts to the currentLocation action of the profile. Then
	// the app data loads again.
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import RulerIcon from '@lucide/svelte/icons/ruler';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import WashingMachineIcon from '@lucide/svelte/icons/washing-machine';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import {
		activeCategory,
		addUrlFor,
		closetIsActive,
		hereToast,
		LAUNDRY_PATH,
		PROFILE_PATH,
		SETTINGS_PATH,
		type NavCloset,
		type NavState
	} from '../../shell/nav';
	import * as Sidebar from '../ui/sidebar';
	import NavClosetEntry from './nav-closet.svelte';

	let {
		closets,
		dirty,
		active,
		openId,
		onOpen
	}: {
		/** One closet per live location, in their order. */
		closets: NavCloset[];
		/** The count of dirty items, for the Laundry entry. */
		dirty: number;
		/** What the current address shows. */
		active: NavState;
		/** The closet that is open, or null. */
		openId: string | null;
		onOpen: (id: string | null) => void;
	} = $props();

	const many = $derived(closets.length > 1);

	// The change of the current location that is on its way: the closet and the new state.
	let change = $state<{ id: string; name: string; here: boolean } | null>(null);
	let sending = $state(false);
	let formRef = $state<HTMLFormElement | null>(null);

	async function setHere(closet: NavCloset, here: boolean) {
		if (sending) return;
		change = { id: closet.id, name: closet.name, here };
		await tick(); // The hidden input has the new value now.
		formRef?.requestSubmit();
	}

	// A row is 40 px on a phone (the sheet) and 32 px from md:. Text is text-sm.
	const ROW = 'h-10 text-sm md:h-8 data-active:font-semibold';
</script>

<Sidebar.Group>
	<Sidebar.GroupContent>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					tooltipContent="Add item"
					isActive={active.section === 'add'}
					class="{ROW} bg-primary font-medium text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground data-active:bg-primary data-active:text-primary-foreground"
				>
					{#snippet child({ props })}
						<a href={addUrlFor(page.url)} {...props}>
							<PlusIcon />
							<span>Add item</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
	</Sidebar.GroupContent>
</Sidebar.Group>

<Sidebar.Group>
	<Sidebar.Menu>
		<Sidebar.MenuItem>
			<Sidebar.MenuButton
				tooltipContent="Overview"
				isActive={active.section === 'overview'}
				class={ROW}
			>
				{#snippet child({ props })}
					<a href="/" {...props}>
						<LayoutDashboardIcon />
						<span>Overview</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>

		{#each closets as closet (closet.id)}
			<NavClosetEntry
				{closet}
				{many}
				open={openId === closet.id}
				onOpenChange={(open: boolean) => onOpen(open ? closet.id : null)}
				isActive={closetIsActive(closet, active)}
				activeCategory={activeCategory(closet, active)}
				busy={sending}
				onHere={(here: boolean) => setHere(closet, here)}
			/>
		{/each}

		<Sidebar.MenuItem>
			<Sidebar.MenuButton
				tooltipContent={dirty > 0 ? `Laundry. ${dirty} dirty` : 'Laundry'}
				isActive={active.section === 'laundry'}
				class={ROW}
			>
				{#snippet child({ props })}
					<a href={LAUNDRY_PATH} {...props}>
						<WashingMachineIcon />
						<span class="truncate">Laundry</span>
						{#if dirty > 0}<span class="sr-only">, {dirty} dirty items</span>{/if}
					</a>
				{/snippet}
			</Sidebar.MenuButton>
			{#if dirty > 0}
				<Sidebar.MenuBadge
					aria-hidden="true"
					class="bg-sidebar-accent text-sidebar-accent-foreground max-md:top-2.5! max-md:right-2.5"
				>
					{dirty}
				</Sidebar.MenuBadge>
			{/if}
		</Sidebar.MenuItem>

		<Sidebar.MenuItem>
			<Sidebar.MenuButton
				tooltipContent="Profile"
				isActive={active.section === 'profile'}
				class={ROW}
			>
				{#snippet child({ props })}
					<a href={PROFILE_PATH} {...props}>
						<RulerIcon />
						<span>Profile</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>

		<Sidebar.MenuItem>
			<Sidebar.MenuButton
				tooltipContent="Settings"
				isActive={active.section === 'settings'}
				class={ROW}
			>
				{#snippet child({ props })}
					<a href={SETTINGS_PATH} {...props}>
						<SettingsIcon />
						<span>Settings</span>
					</a>
				{/snippet}
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>
	</Sidebar.Menu>
</Sidebar.Group>

<form
	bind:this={formRef}
	method="POST"
	action="{PROFILE_PATH}?/currentLocation"
	hidden
	use:enhance={() => {
		sending = true;
		const sent = change;
		return async ({ result, update }) => {
			sending = false;
			if (result.type === 'success') {
				await update();
				if (sent) toast.success(hereToast(sent.name, sent.here));
				return;
			}
			const data: Record<string, unknown> | undefined =
				result.type === 'failure' ? result.data : undefined;
			const issues = data?.issues;
			const first: unknown =
				issues && typeof issues === 'object' ? Object.values(issues)[0] : undefined;
			toast.error(typeof first === 'string' ? first : 'Not saved. Try again');
		};
	}}
>
	<input type="hidden" name="currentLocationId" value={change?.here ? change.id : ''} />
</form>
