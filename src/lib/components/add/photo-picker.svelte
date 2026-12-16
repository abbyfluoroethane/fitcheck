<script lang="ts">
	// The photo of the quick add form. A tap on the empty tile opens the camera. The button under
	// it picks from the library. With a photo, Retake and Remove sit on the photo. The file input
	// stays in the form, so the file posts with it and stays after a failed post. A file that is
	// not a photo the server reads is refused at once (checkPhotoFile): `onIssue` gets the message
	// and the input is cleared, so a save never sends it. The width comes from the parent.
	import CameraIcon from '@lucide/svelte/icons/camera';
	import ImageIcon from '@lucide/svelte/icons/image';
	import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
	import XIcon from '@lucide/svelte/icons/x';
	import { AspectRatio } from '#lib/components/ui/aspect-ratio/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { checkPhotoFile } from '#lib/item-form/summary.ts';

	let {
		previewUrl = $bindable(null),
		input = $bindable(null),
		disabled = false,
		invalid = false,
		onIssue
	}: {
		previewUrl?: string | null;
		input?: HTMLInputElement | null;
		disabled?: boolean;
		invalid?: boolean;
		/** The message of a refused file, or null when the file is good or gone. */
		onIssue?: (message: string | null) => void;
	} = $props();

	function pick(camera: boolean) {
		if (!input) return;
		if (camera) input.setAttribute('capture', 'environment');
		else input.removeAttribute('capture');
		input.click();
	}

	async function onchange() {
		const file = input?.files?.[0];
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = null;
		if (!file) {
			onIssue?.(null);
			return;
		}
		const issue = await checkPhotoFile(file);
		if (issue) {
			if (input) input.value = '';
			onIssue?.(issue);
			return;
		}
		onIssue?.(null);
		previewUrl = URL.createObjectURL(file);
	}

	function clear() {
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = null;
		if (input) input.value = '';
		onIssue?.(null);
	}

	const OVERLAY_BUTTON =
		'h-9 flex-1 border-0 bg-background/85 px-2 text-xs text-foreground backdrop-blur hover:bg-background dark:bg-background/85 dark:hover:bg-background';
</script>

<div class="flex w-full flex-col gap-2">
	<AspectRatio ratio={3 / 4} class="overflow-hidden rounded-lg">
		{#if previewUrl}
			<img src={previewUrl} alt="New item" class="size-full rounded-lg object-cover" />
			<div class="absolute inset-x-0 bottom-0 flex gap-1.5 p-1.5">
				<Button
					data-photo-trigger
					variant="outline"
					class={OVERLAY_BUTTON}
					{disabled}
					onclick={() => pick(true)}
				>
					<RefreshCwIcon data-icon="inline-start" /> Retake
				</Button>
				<Button variant="outline" class={OVERLAY_BUTTON} {disabled} onclick={clear}>
					<XIcon data-icon="inline-start" /> Remove
				</Button>
			</div>
		{:else}
			<button
				type="button"
				data-photo-trigger
				aria-label="Take photo"
				{disabled}
				onclick={() => pick(true)}
				class={[
					'flex size-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted/50 text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50',
					invalid && 'border-destructive'
				]}
			>
				<CameraIcon class="size-10" aria-hidden="true" />
				<span class="text-sm font-medium text-foreground">Take photo</span>
				<span class="text-xs">Optional</span>
			</button>
		{/if}
	</AspectRatio>
	{#if !previewUrl}
		<Button variant="outline" class="h-11 text-sm md:h-9" {disabled} onclick={() => pick(false)}>
			<ImageIcon data-icon="inline-start" /> From library
		</Button>
	{/if}
	<input
		bind:this={input}
		type="file"
		name="photo"
		accept="image/*"
		class="sr-only"
		tabindex="-1"
		{onchange}
	/>
</div>
