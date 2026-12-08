<script lang="ts">
	// The login page, with no sidebar.
	import LoginForm from '#lib/components/auth/login-form.svelte';
	import { CenteredPage } from '#lib/components/shared/index.ts';
	import type { PageProps } from './$types';

	let { form }: PageProps = $props();
</script>

<CenteredPage>
	<LoginForm error={form?.error} />
</CenteredPage>
