// The steps of the setup wizard, in order. Client and server.

export const SETUP_STEPS = [
	{ id: 'welcome', title: 'Welcome', purpose: 'See what you need and what setup does.' },
	{ id: 'origin', title: 'Public URL', purpose: 'Check the address that fitcheck uses.' },
	{
		id: 'issuer',
		title: 'Pocket ID server',
		purpose: 'Connect fitcheck to your Pocket ID server.'
	},
	{
		id: 'client',
		title: 'Login client',
		purpose: 'Make a login client for fitcheck in Pocket ID.'
	},
	{ id: 'owner', title: 'Sign in', purpose: 'Sign in with Pocket ID to become the owner.' },
	{
		id: 'connector',
		title: 'Claude connector',
		purpose: 'Let Claude search your closet and see the photos.'
	},
	{ id: 'done', title: 'Done', purpose: 'Finish setup and open fitcheck.' }
] as const;

export type SetupStepId = (typeof SETUP_STEPS)[number]['id'];

const ids: readonly string[] = SETUP_STEPS.map((step) => step.id);

/** The step with this id, or null. */
export function parseStep(value: string | null | undefined): SetupStepId | null {
	return value && ids.includes(value) ? (value as SetupStepId) : null;
}

/** Position of a step, from 0. */
export const stepIndex = (id: SetupStepId) => ids.indexOf(id);

/** The step after `id`, or null after the last step. */
export function nextStep(id: SetupStepId): SetupStepId | null {
	return SETUP_STEPS[stepIndex(id) + 1]?.id ?? null;
}

/** The step before `id`, or null before the first step. */
export function previousStep(id: SetupStepId): SetupStepId | null {
	const index = stepIndex(id);
	return index > 0 ? SETUP_STEPS[index - 1].id : null;
}

/** The entry of a step. */
export const stepOf = (id: SetupStepId) => SETUP_STEPS[stepIndex(id)];

/** The address of a step. */
export const stepUrl = (id: SetupStepId): `/setup?step=${SetupStepId}` => `/setup?step=${id}`;

/** The address of a form action of a step. The step stays in the address after the action. */
export const actionUrl = (id: SetupStepId, action: string) => `?step=${id}&/${action}`;
