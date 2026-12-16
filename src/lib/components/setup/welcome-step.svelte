<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Card from '../ui/card';
	import StepFooter from './step-footer.svelte';
	import StepHeader from './step-header.svelte';
	import { GROUP_LABEL } from './look';

	const DOCS = 'https://github.com/abbyfluoroethane/fitcheck/blob/main/docs';
</script>

<Card.Root class="text-sm md:[--card-spacing:--spacing(6)]">
	<StepHeader step="welcome" />
	<form method="POST" use:enhance class="contents">
		<input type="hidden" name="step" value="welcome" />
		<Card.Content class="flex flex-col gap-5">
			<p>This sets up fitcheck in about 10 minutes. You can come back to each step later.</p>
			<div class="flex flex-col gap-2">
				<h2 class={GROUP_LABEL}>You need</h2>
				<ul class="flex list-disc flex-col gap-1 pl-5 text-muted-foreground">
					<li>A Pocket ID server and an admin account on it.</li>
					<li>The public https address of fitcheck.</li>
				</ul>
			</div>
			<div class="flex flex-col gap-2">
				<h2 class={GROUP_LABEL}>You will</h2>
				<ol class="flex list-decimal flex-col gap-1 pl-5 text-muted-foreground">
					<li>Check the public URL.</li>
					<li>Connect fitcheck to your Pocket ID server.</li>
					<li>Make a login client in Pocket ID.</li>
					<li>Sign in. That makes you the owner.</li>
					<li>Connect Claude, if you want to.</li>
				</ol>
			</div>
			<p class="text-xs text-muted-foreground">
				Help: the <a class="underline underline-offset-4" href="{DOCS}/deploy.md">deploy guide</a>
				and the
				<a class="underline underline-offset-4" href="{DOCS}/mcp-auth.md">MCP auth guide</a>.
			</p>
		</Card.Content>
		<StepFooter step="welcome" action="next" label="Start" />
	</form>
</Card.Root>
