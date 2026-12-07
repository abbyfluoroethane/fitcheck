<script lang="ts">
	// The settings page after setup: one link per step, with what it holds now.
	import { resolve } from '$app/paths';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import type { SettingKey } from '#lib/server/env.ts';
	import type { SettingView } from '#lib/server/setup.ts';
	import { stepUrl, type SetupStepId } from '#lib/setup/steps.ts';

	interface Props {
		origin: string;
		settings: Record<SettingKey, SettingView>;
		ownerName: string | null;
	}
	let { origin, settings, ownerName }: Props = $props();

	const describe = (view: SettingView, empty: string) =>
		view.source === 'env'
			? 'set by environment variable'
			: (view.value ?? (view.saved ? 'saved' : empty));

	const rows: { step: SetupStepId; title: string; detail: string }[] = $derived([
		{ step: 'origin', title: 'public URL', detail: origin },
		{
			step: 'issuer',
			title: 'Pocket ID server',
			detail: describe(settings.OIDC_ISSUER, 'not set')
		},
		{ step: 'client', title: 'login client', detail: describe(settings.OIDC_CLIENT_ID, 'not set') },
		{ step: 'owner', title: 'owner', detail: ownerName ?? 'not signed in' },
		{
			step: 'connector',
			title: 'Claude connector',
			detail: settings.MCP_API_TOKEN.saved ? 'static token saved' : 'OAuth through Pocket ID'
		}
	]);
</script>

<main class="fk-enter-children mx-auto flex w-full max-w-xl flex-col gap-4 p-4 pb-16">
	<h1 class="fk-title">settings</h1>
	<ul class="flex flex-col">
		{#each rows as row (row.step)}
			<li class="border-b border-border">
				<a
					href={resolve(stepUrl(row.step))}
					class="flex min-h-16 items-center gap-3 py-3 no-underline"
				>
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="fk-subheading text-foreground">{row.title}</span>
						<span class="fk-small fk-muted truncate">{row.detail}</span>
					</span>
					<ChevronRight class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
				</a>
			</li>
		{/each}
	</ul>
</main>
