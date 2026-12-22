<script lang="ts">
	// The location switcher at the top of the sidebar: "At: Home", or "Everywhere". It says where
	// the owner is now, for Claude and for quick add. It does not filter the web closet. A pick
	// posts to the currentLocation action of the profile, then the app data loads again.
	import { enhance } from '$app/forms';
	import ChevronsUpDownIcon from '@lucide/svelte/icons/chevrons-up-down';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { PROFILE_PATH, switcherLabel, type NavLocation } from '../../shell/nav';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import * as Sidebar from '../ui/sidebar';
	import { useSidebar } from '../ui/sidebar';

	let {
		locations,
		currentId
	}: {
		locations: NavLocation[];
		/** The current location, or null for everywhere. */
		currentId: string | null;
	} = $props();

	const sidebar = useSidebar();
	const EVERYWHERE = '';

	// The menu shows the pick at once. A new load sets it again.
	let value = $derived(currentId ?? EVERYWHERE);
	let sending = $state(false);
	let formRef = $state<HTMLFormElement | null>(null);
	const label = $derived(switcherLabel(locations, value || null));

	async function pick(next: string) {
		if (next === (currentId ?? EVERYWHERE) || sending) return;
		value = next;
		await tick(); // The hidden input has the new value now.
		formRef?.requestSubmit();
	}

	const ITEM = 'min-h-10 text-sm md:min-h-8';
</script>

<Sidebar.Menu>
	<Sidebar.MenuItem>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}
					<Sidebar.MenuButton
						tooltipContent={label}
						class="h-10 text-sm data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground md:h-8"
						aria-busy={sending || undefined}
						{...props}
						aria-label="Where you are: {label}. Change"
					>
						{#if value}<MapPinIcon />{:else}<GlobeIcon />{/if}
						<span class="truncate">{label}</span>
						<ChevronsUpDownIcon class="ms-auto size-4 text-muted-foreground" />
					</Sidebar.MenuButton>
				{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content
				class="w-(--bits-dropdown-menu-anchor-width) min-w-56 rounded-lg"
				side={sidebar.isMobile ? 'bottom' : 'right'}
				align="start"
				sideOffset={4}
			>
				<DropdownMenu.Label>Where are you?</DropdownMenu.Label>
				<DropdownMenu.RadioGroup bind:value={() => value, pick}>
					<DropdownMenu.RadioItem value={EVERYWHERE} class={ITEM} closeOnSelect>
						<GlobeIcon />
						Everywhere
					</DropdownMenu.RadioItem>
					<DropdownMenu.Separator />
					{#each locations as location (location.id)}
						<DropdownMenu.RadioItem value={location.id} class={ITEM} closeOnSelect>
							<MapPinIcon />
							<span class="truncate">{location.name}</span>
						</DropdownMenu.RadioItem>
					{/each}
				</DropdownMenu.RadioGroup>
				<DropdownMenu.Separator />
				<p class="px-2 py-1.5 text-xs text-muted-foreground">
					Claude styles you from the clothes here. New items go here too.
				</p>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	</Sidebar.MenuItem>
</Sidebar.Menu>

<form
	bind:this={formRef}
	method="POST"
	action="{PROFILE_PATH}?/currentLocation"
	hidden
	use:enhance={() => {
		sending = true;
		const picked = value;
		return async ({ result, update }) => {
			sending = false;
			if (result.type === 'success') {
				await update();
				toast.success(picked ? switcherLabel(locations, picked) : 'Everywhere');
				return;
			}
			value = currentId ?? EVERYWHERE;
			const data: Record<string, unknown> | undefined =
				result.type === 'failure' ? result.data : undefined;
			const issues = data?.issues;
			const first: unknown =
				issues && typeof issues === 'object' ? Object.values(issues)[0] : undefined;
			toast.error(typeof first === 'string' ? first : 'Not saved. Try again');
		};
	}}
>
	<input type="hidden" name="currentLocationId" {value} />
</form>
