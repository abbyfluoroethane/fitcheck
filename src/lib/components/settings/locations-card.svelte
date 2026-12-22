<script lang="ts">
	// The Locations part of the settings screen: the places where the owner keeps clothes. Add,
	// rename, put in order (up and down), make the default, archive. Archive asks where the items
	// go first. Each change is a form action of the settings screen with a toast. A refused name
	// shows next to its field.
	import { enhance, type SubmitFunction } from '$app/forms';
	import ArchiveIcon from '@lucide/svelte/icons/archive';
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import EllipsisIcon from '@lucide/svelte/icons/ellipsis';
	import PencilIcon from '@lucide/svelte/icons/pencil';
	import PlusIcon from '@lucide/svelte/icons/plus';
	import StarIcon from '@lucide/svelte/icons/star';
	import { toast } from 'svelte-sonner';
	import { LOCATION_NAME_MAX, type Location } from '../../shared/locations';
	import { FIELD, INVALID_LABEL } from '../../item-form/look';
	import { locationClosetUrl } from '../../shell/nav';
	import { cn } from '../../utils';
	import LocationPicker from '../shared/location-picker.svelte';
	import { Badge } from '../ui/badge';
	import { Button } from '../ui/button';
	import * as DropdownMenu from '../ui/dropdown-menu';
	import * as Field from '../ui/field';
	import { Input } from '../ui/input';
	import * as Item from '../ui/item';
	import { Spinner } from '../ui/spinner';
	import EditorSheet from './editor-sheet.svelte';
	import SettingsSection from './settings-section.svelte';

	let { locations }: { locations: Location[] } = $props();

	/** The form that is sending, like "create" or "move:<id>". */
	let busy = $state<string | null>(null);
	let newName = $state('');
	let addIssue = $state<string | null>(null);

	let renameOpen = $state(false);
	let renameId = $state('');
	let renameName = $state('');
	let renameIssue = $state<string | null>(null);

	let archiveOpen = $state(false);
	let archiveId = $state('');
	let moveToId = $state('');
	let archiveIssue = $state<string | null>(null);

	const renaming = $derived(locations.find((entry) => entry.id === renameId) ?? null);
	const archiving = $derived(locations.find((entry) => entry.id === archiveId) ?? null);
	const targets = $derived(locations.filter((entry) => entry.id !== archiveId));
	const count = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;

	const TOUCH = 'h-11 md:h-9';
	const ICON = 'size-11 md:size-8';

	function openRename(location: Location) {
		renameId = location.id;
		renameName = location.name;
		renameIssue = null;
		renameOpen = true;
	}

	function openArchive(location: Location) {
		archiveId = location.id;
		// The default is the usual place for the items. It cannot be archived itself.
		moveToId =
			locations.find((entry) => entry.isDefault && entry.id !== location.id)?.id ??
			locations.find((entry) => entry.id !== location.id)?.id ??
			'';
		archiveIssue = null;
		archiveOpen = true;
	}

	/**
	 * The enhance of one form. A good result toasts the message and reloads the data. A refused
	 * one gives its issues to `onIssues`, or toasts the form-level message.
	 */
	const submit =
		(
			key: string,
			options: {
				onIssues?: (issues: Record<string, string>) => boolean;
				onDone?: () => void;
			} = {}
		): SubmitFunction =>
		() => {
			busy = key;
			return async ({ result, update }) => {
				busy = null;
				if (result.type === 'success') {
					await update({ reset: false });
					const message: unknown = result.data?.message;
					if (typeof message === 'string') toast.success(message);
					options.onDone?.();
					return;
				}
				if (result.type === 'failure') {
					const issues = (result.data?.issues ?? {}) as Record<string, string>;
					if (options.onIssues?.(issues)) return;
					toast.error(issues._form ?? Object.values(issues)[0] ?? 'That did not work. Try again');
					return;
				}
				await update();
			};
		};
</script>

<SettingsSection
	title="Locations"
	description="Where you keep your clothes: a closet, a dresser, a bin, another home. New items go to the default."
>
	<Item.Group class="-mx-3 w-auto gap-0 has-data-[size=sm]:gap-0">
		{#each locations as location, index (location.id)}
			{#if index > 0}<Item.Separator class="mx-3 my-0 data-horizontal:w-auto" />{/if}
			<Item.Root size="sm" class="flex-nowrap gap-2 pe-1">
				<Item.Content class="min-w-0">
					<Item.Title class="flex min-w-0 items-center gap-2 text-sm">
						<a
							href={locationClosetUrl(location.id)}
							class="truncate rounded-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
						>
							{location.name}
						</a>
						{#if location.isDefault}<Badge variant="secondary">Default</Badge>{/if}
					</Item.Title>
					<Item.Description>{count(location.itemCount ?? 0)}</Item.Description>
				</Item.Content>
				<Item.Actions class="gap-0.5">
					<form
						method="POST"
						action="?/moveLocation"
						class="contents"
						use:enhance={submit(`move:${location.id}`)}
					>
						<input type="hidden" name="id" value={location.id} />
						<Button
							type="submit"
							name="direction"
							value="up"
							variant="ghost"
							size="icon"
							class={ICON}
							disabled={index === 0 || busy !== null}
							aria-label="Move {location.name} up"
						>
							<ArrowUpIcon />
						</Button>
						<Button
							type="submit"
							name="direction"
							value="down"
							variant="ghost"
							size="icon"
							class={ICON}
							disabled={index === locations.length - 1 || busy !== null}
							aria-label="Move {location.name} down"
						>
							<ArrowDownIcon />
						</Button>
					</form>
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button
									{...props}
									variant="ghost"
									size="icon"
									class={ICON}
									disabled={busy !== null}
									aria-label="More for {location.name}"
								>
									{#if busy === `default:${location.id}`}<Spinner />{:else}<EllipsisIcon />{/if}
								</Button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="end" class="min-w-48">
							<DropdownMenu.Item
								class="min-h-10 text-sm md:min-h-8"
								onSelect={() => openRename(location)}
							>
								<PencilIcon />
								Rename
							</DropdownMenu.Item>
							{#if !location.isDefault}
								<DropdownMenu.Item
									class="min-h-10 text-sm md:min-h-8"
									onSelect={() =>
										document
											.querySelector<HTMLFormElement>(`#default-${location.id}`)
											?.requestSubmit()}
								>
									<StarIcon />
									Make default
								</DropdownMenu.Item>
								<DropdownMenu.Separator />
								<DropdownMenu.Item
									variant="destructive"
									class="min-h-10 text-sm md:min-h-8"
									onSelect={() => openArchive(location)}
								>
									<ArchiveIcon />
									Archive…
								</DropdownMenu.Item>
							{:else}
								<DropdownMenu.Separator />
								<p class="px-2 py-1.5 text-xs text-muted-foreground">
									To archive the default, make another location the default first.
								</p>
							{/if}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
					<form
						id="default-{location.id}"
						method="POST"
						action="?/setDefault"
						hidden
						use:enhance={submit(`default:${location.id}`)}
					>
						<input type="hidden" name="id" value={location.id} />
					</form>
				</Item.Actions>
			</Item.Root>
		{/each}
	</Item.Group>

	<form
		method="POST"
		action="?/createLocation"
		use:enhance={submit('create', {
			onIssues: (issues) => {
				addIssue = issues.name ?? issues._form ?? null;
				return addIssue !== null;
			},
			onDone: () => {
				newName = '';
				addIssue = null;
			}
		})}
	>
		<Field.Field data-invalid={addIssue ? true : undefined} class={FIELD}>
			<Field.Label for="new-location" class="sr-only">New location</Field.Label>
			<div class="flex gap-2">
				<Input
					id="new-location"
					name="name"
					placeholder="New location, like Dresser"
					maxlength={LOCATION_NAME_MAX}
					autocomplete="off"
					autocapitalize="words"
					bind:value={newName}
					oninput={() => (addIssue = null)}
					aria-invalid={addIssue ? true : undefined}
					class={cn(TOUCH, 'text-base md:text-sm')}
				/>
				<Button
					type="submit"
					variant="outline"
					class={cn(TOUCH, 'shrink-0 px-3')}
					disabled={busy !== null || newName.trim() === ''}
				>
					{#if busy === 'create'}<Spinner />{:else}<PlusIcon />{/if}
					Add
				</Button>
			</div>
			{#if addIssue}<Field.Error>{addIssue}</Field.Error>{/if}
		</Field.Field>
	</form>
</SettingsSection>

<EditorSheet bind:open={renameOpen} title="Rename {renaming?.name ?? 'location'}">
	<form
		id="rename-location-form"
		method="POST"
		action="?/renameLocation"
		use:enhance={submit('rename', {
			onIssues: (issues) => {
				renameIssue = issues.name ?? issues._form ?? null;
				return renameIssue !== null;
			},
			onDone: () => (renameOpen = false)
		})}
	>
		<input type="hidden" name="id" value={renameId} />
		<Field.Field data-invalid={renameIssue ? true : undefined} class={FIELD}>
			<Field.Label for="rename-location" class={INVALID_LABEL}>Name</Field.Label>
			<Input
				id="rename-location"
				name="name"
				maxlength={LOCATION_NAME_MAX}
				autocomplete="off"
				autocapitalize="words"
				bind:value={renameName}
				oninput={() => (renameIssue = null)}
				aria-invalid={renameIssue ? true : undefined}
				class={cn(TOUCH, 'text-base md:text-sm')}
			/>
			<Field.Description>The items stay in it.</Field.Description>
			{#if renameIssue}<Field.Error>{renameIssue}</Field.Error>{/if}
		</Field.Field>
	</form>
	{#snippet footer()}
		<Button variant="outline" class={TOUCH} onclick={() => (renameOpen = false)}>Cancel</Button>
		<Button
			type="submit"
			form="rename-location-form"
			class={TOUCH}
			disabled={busy !== null || renameName.trim() === ''}
		>
			{#if busy === 'rename'}<Spinner />{/if}
			Rename
		</Button>
	{/snippet}
</EditorSheet>

<EditorSheet
	bind:open={archiveOpen}
	title="Archive {archiving?.name ?? 'location'}?"
	description={archiving && (archiving.itemCount ?? 0) > 0
		? `${archiving.name} has ${count(archiving.itemCount ?? 0)}. They move to the location you choose. Archived items move too.`
		: `${archiving?.name ?? 'It'} has no items. Archived items in it move to the location you choose.`}
>
	<form
		id="archive-location-form"
		method="POST"
		action="?/archiveLocation"
		use:enhance={submit('archive', {
			onIssues: (issues) => {
				archiveIssue = issues.moveToId ?? issues._form ?? null;
				return archiveIssue !== null;
			},
			onDone: () => (archiveOpen = false)
		})}
	>
		<input type="hidden" name="id" value={archiveId} />
		<Field.Field data-invalid={archiveIssue ? true : undefined} class={FIELD}>
			<Field.Label for="archive-move-to" class={INVALID_LABEL}>Move the items to</Field.Label>
			<LocationPicker
				id="archive-move-to"
				name="moveToId"
				locations={targets}
				bind:value={moveToId}
				invalid={Boolean(archiveIssue)}
			/>
			{#if archiveIssue}<Field.Error>{archiveIssue}</Field.Error>{/if}
		</Field.Field>
	</form>
	{#snippet footer()}
		<Button variant="outline" class={TOUCH} onclick={() => (archiveOpen = false)}>Cancel</Button>
		<Button
			type="submit"
			form="archive-location-form"
			variant="destructive"
			class={TOUCH}
			disabled={busy !== null || !moveToId}
		>
			{#if busy === 'archive'}<Spinner />{/if}
			{(archiving?.itemCount ?? 0) > 0 ? 'Archive and move' : 'Archive'}
		</Button>
	{/snippet}
</EditorSheet>
