<script lang="ts">
	// The photo of the quick add form. A tap on the tile opens the camera, or retakes the photo.
	// The button under it picks from the library, or removes the photo. The file input stays in
	// the form, so the file posts with it and stays after a failed post.
	import CameraIcon from '@lucide/svelte/icons/camera';
	import ImageIcon from '@lucide/svelte/icons/image';
	import XIcon from '@lucide/svelte/icons/x';
	import { AspectRatio } from '#lib/components/ui/aspect-ratio/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';

	let {
		previewUrl = $bindable(null),
		input = $bindable(null),
		disabled = false
	}: { previewUrl?: string | null; input?: HTMLInputElement | null; disabled?: boolean } = $props();

	function pick(camera: boolean) {
		if (!input) return;
		if (camera) input.setAttribute('capture', 'environment');
		else input.removeAttribute('capture');
		input.click();
	}

	function onchange() {
		const file = input?.files?.[0];
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = file ? URL.createObjectURL(file) : null;
	}

	function clear() {
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = null;
		if (input) input.value = '';
	}
</script>

<div class="flex w-36 shrink-0 flex-col gap-2 sm:w-44">
	<AspectRatio ratio={3 / 4}>
		<button
			type="button"
			data-photo-trigger
			aria-label={previewUrl ? 'Retake photo' : 'Take photo'}
			{disabled}
			onclick={() => pick(true)}
			class="flex size-full flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed bg-muted/50 text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
		>
			{#if previewUrl}
				<img src={previewUrl} alt="" class="size-full object-cover" />
			{:else}
				<CameraIcon class="size-10" aria-hidden="true" />
				<span class="text-sm">Take photo</span>
				<span class="text-xs">Optional</span>
			{/if}
		</button>
	</AspectRatio>
	{#if previewUrl}
		<Button type="button" variant="ghost" size="sm" {disabled} onclick={clear}>
			<XIcon data-icon="inline-start" /> Remove
		</Button>
	{:else}
		<Button type="button" variant="outline" size="sm" {disabled} onclick={() => pick(false)}>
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
