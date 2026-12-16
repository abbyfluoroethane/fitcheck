<script lang="ts">
	// The settings of the server, for admins: the login and the users. Closed on a phone.
	import type { SettingSource } from '../../server/env';
	import type { SetupFormResult } from '../../setup/form';
	import type { LoginRowsInput, SettingInfo } from '../../setup/settings';
	import LoginCard from './login-card.svelte';
	import SettingsSection from './settings-section.svelte';
	import UsersCard from './users-card.svelte';

	let {
		login,
		clientSecret,
		callbackUrl,
		users,
		allowAnyUser,
		result
	}: {
		login: LoginRowsInput;
		clientSecret: SettingInfo;
		callbackUrl: string;
		users: {
			id: string;
			name: string;
			email: string | null;
			lastSeenAt: string;
			isAdmin: boolean;
		}[];
		allowAnyUser: { value: boolean; source: SettingSource };
		result: SetupFormResult | null;
	} = $props();

	const admins = $derived(users.filter((user) => user.isAdmin).map((user) => user.name));
</script>

<SettingsSection
	title="Server"
	description="The login and the users. Only admins see this."
	collapsible
>
	<div class="flex flex-col gap-6">
		<LoginCard input={login} {clientSecret} {callbackUrl} {admins} {result} />
		<div class="flex flex-col gap-6 border-t pt-5">
			<UsersCard {users} {allowAnyUser} />
		</div>
	</div>
</SettingsSection>
