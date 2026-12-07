<script lang="ts">
	import { enhance } from '$app/forms';
	import StepNav from './StepNav.svelte';
</script>

<form method="POST" use:enhance class="flex flex-col gap-4">
	<input type="hidden" name="step" value="welcome" />
	<p class="text-base">
		Hi. This sets up fitcheck in about 10 minutes. You can come back to each step later.
	</p>
	<p class="fk-label">You need</p>
	<ul class="flex list-disc flex-col gap-2 pl-6 text-base">
		<li>A Pocket ID server, and an admin account on it.</li>
		<li>Pocket ID 2.13.0 or later, if you want to connect Claude.</li>
		<li>The public https address of fitcheck.</li>
	</ul>
	<p class="fk-label">You will</p>
	<ol class="flex list-decimal flex-col gap-2 pl-6 text-base">
		<li>Check the public URL.</li>
		<li>Connect fitcheck to your Pocket ID server.</li>
		<li>Make a login client in Pocket ID.</li>
		<li>Sign in. That makes you the owner.</li>
		<li>Connect Claude, if you want to.</li>
	</ol>
	<p class="fk-small fk-muted">
		Help: <a
			class="underline"
			href="https://github.com/abbyfluoroethane/fitcheck/blob/main/docs/deploy.md"
		>
			deploy guide
		</a>
		and
		<a
			class="underline"
			href="https://github.com/abbyfluoroethane/fitcheck/blob/main/docs/mcp-auth.md"
		>
			MCP auth guide
		</a>.
	</p>
	<StepNav step="welcome" action="next" nextLabel="Start" />
</form>
