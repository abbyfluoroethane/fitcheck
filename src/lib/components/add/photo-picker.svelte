<script lang="ts">
	// The photo of the quick add form. A tap opens the camera. The file input stays in the form,
	// so the file posts with it and stays after a failed post.
	import CameraIcon from '@lucide/svelte/icons/camera';
	import ImageIcon from '@lucide/svelte/icons/image';
	import RotateCcwIcon from '@lucide/svelte/icons/rotate-ccw';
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

<div class="flex items-stretch gap-4">
	<div class="w-36 shrink-0 sm:w-44">
		<AspectRatio ratio={3 / 4}>
			<button
				type="button"
				data-photo-trigger
				aria-label={previewUrl ? 'Retake photo' : 'Take photo'}
				{disabled}
				onclick={() => pick(true)}
				class="flex size-full items-center justify-center overflow-hidden rounded-lg border border-dashed bg-muted/50 text-muted-foreground transition-colors outline-none hover:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
			>
				{#if previewUrl}
					<img src={previewUrl} alt="" class="size-full object-cover" />
				{:else}
					<CameraIcon class="size-10" aria-hidden="true" />
				{/if}
			</button>
		</AspectRatio>
	</div>
	<div class="flex flex-1 flex-col justify-center gap-2">
		{#if previewUrl}
			<Button type="button" variant="outline" size="lg" {disabled} onclick={() => pick(true)}>
				<RotateCcwIcon data-icon="inline-start" /> Retake
			</Button>
			<Button type="button" variant="ghost" size="lg" {disabled} onclick={clear}>
				<XIcon data-icon="inline-start" /> Remove
			</Button>
		{:else}
			<Button type="button" variant="outline" size="lg" {disabled} onclick={() => pick(true)}>
				<CameraIcon data-icon="inline-start" /> Take photo
			</Button>
			<Button type="button" variant="ghost" size="lg" {disabled} onclick={() => pick(false)}>
				<ImageIcon data-icon="inline-start" /> Choose from library
			</Button>
		{/if}
		<p class="text-xs text-muted-foreground">The photo is optional.</p>
	</div>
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
