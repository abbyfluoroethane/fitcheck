<script lang="ts">
	// The filter controls of the closet. On a wide screen they sit in one row. In the drawer on a
	// phone they stack, each with a label.
	import { colorLabel } from '../../shared/colors';
	import { STATUSES, STATUS_LABELS, type SectionCount, type TagCount } from '../../shared/types';
	import type { ClosetState } from '../../closet/filters';
	import { cn } from '../../utils';
	import * as Field from '../ui/field';
	import { NativeSelect, NativeSelectOption } from '../ui/native-select';
	import { Switch } from '../ui/switch';
	import { showCloset } from './navigate';

	let {
		closet,
		sections,
		colors,
		tags,
		layout = 'row',
		class: className
	}: {
		closet: ClosetState;
		sections: SectionCount[];
		colors: string[];
		tags: TagCount[];
		layout?: 'row' | 'stack';
		class?: string;
	} = $props();

	const stack = $derived(layout === 'stack');
	const id = (name: string) => `closet-${layout}-${name}`;
	const showSection = $derived(closet.category !== null || closet.section !== null);

	/** The options of a select, with the current value added when the list lacks it. */
	function withCurrent(values: string[], current: string | null): string[] {
		if (!current || values.some((v) => v.toLowerCase() === current.toLowerCase())) return values;
		return [current, ...values];
	}
	const sectionNames = $derived(
		withCurrent(
			sections.filter((s) => s.count > 0).map((s) => s.section),
			closet.section
		)
	);
	const colorNames = $derived(withCurrent(colors, closet.color));
	const tagNames = $derived(
		withCurrent(
			tags.map((t) => t.name),
			closet.tag
		)
	);
	const sectionCount = (name: string) => sections.find((s) => s.section === name)?.count;
	const tagCount = (name: string) => tags.find((t) => t.name === name)?.count;

	type SelectEvent = Event & { currentTarget: HTMLSelectElement };
	const pick = (event: SelectEvent) => event.currentTarget.value || null;

	const setSection = (event: SelectEvent) => showCloset({ ...closet, section: pick(event) });
	const setColor = (event: SelectEvent) => showCloset({ ...closet, color: pick(event) });
	const setTag = (event: SelectEvent) => showCloset({ ...closet, tag: pick(event) });
	function setStatus(event: SelectEvent) {
		const value = pick(event);
		return showCloset({ ...closet, status: STATUSES.find((s) => s === value) ?? null });
	}
	const setNoPhoto = (checked: boolean) => showCloset({ ...closet, noPhoto: checked });
	const setArchived = (checked: boolean) => showCloset({ ...closet, archived: checked });
</script>

{#snippet label(text: string, forId: string)}
	<Field.Label for={forId} class={stack ? '' : 'sr-only'}>{text}</Field.Label>
{/snippet}

<div class={cn(stack ? 'grid gap-4' : 'flex flex-wrap items-center gap-2', className)}>
	{#if showSection}
		<Field.Field class={stack ? '' : 'w-40'}>
			{@render label('Section', id('section'))}
			<NativeSelect
				id={id('section')}
				class="w-full"
				value={closet.section ?? ''}
				onchange={setSection}
			>
				<NativeSelectOption value="">All sections</NativeSelectOption>
				{#each sectionNames as name (name)}
					{@const count = sectionCount(name)}
					<NativeSelectOption value={name}>
						{name}{count === undefined ? '' : ` (${count})`}
					</NativeSelectOption>
				{/each}
			</NativeSelect>
		</Field.Field>
	{/if}

	<Field.Field class={stack ? '' : 'w-40'}>
		{@render label('Color', id('color'))}
		<NativeSelect id={id('color')} class="w-full" value={closet.color ?? ''} onchange={setColor}>
			<NativeSelectOption value="">All colors</NativeSelectOption>
			{#each colorNames as name (name)}
				<NativeSelectOption value={name}>{colorLabel(name)}</NativeSelectOption>
			{/each}
		</NativeSelect>
	</Field.Field>

	<Field.Field class={stack ? '' : 'w-40'}>
		{@render label('Status', id('status'))}
		<NativeSelect id={id('status')} class="w-full" value={closet.status ?? ''} onchange={setStatus}>
			<NativeSelectOption value="">All statuses</NativeSelectOption>
			{#each STATUSES as status (status)}
				<NativeSelectOption value={status}>{STATUS_LABELS[status]}</NativeSelectOption>
			{/each}
		</NativeSelect>
	</Field.Field>

	<Field.Field class={stack ? '' : 'w-40'}>
		{@render label('Tag', id('tag'))}
		<NativeSelect
			id={id('tag')}
			class="w-full"
			value={closet.tag ?? ''}
			disabled={tagNames.length === 0}
			onchange={setTag}
		>
			<NativeSelectOption value="">All tags</NativeSelectOption>
			{#each tagNames as name (name)}
				{@const count = tagCount(name)}
				<NativeSelectOption value={name}>
					{name}{count === undefined ? '' : ` (${count})`}
				</NativeSelectOption>
			{/each}
		</NativeSelect>
	</Field.Field>

	<Field.Field orientation="horizontal" class={stack ? '' : 'w-auto px-1'}>
		<Switch id={id('no-photo')} checked={closet.noPhoto} onCheckedChange={setNoPhoto} />
		<Field.Label for={id('no-photo')} class="font-normal">No photo</Field.Label>
	</Field.Field>

	<Field.Field orientation="horizontal" class={stack ? '' : 'w-auto px-1'}>
		<Switch id={id('archived')} checked={closet.archived} onCheckedChange={setArchived} />
		<Field.Label for={id('archived')} class="font-normal">Show archived</Field.Label>
	</Field.Field>
</div>
