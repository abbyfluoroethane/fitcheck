// The steps of the setup wizard, in order. Client and server.

export const SETUP_STEPS = [
	{ id: 'welcome', title: 'welcome' },
	{ id: 'origin', title: 'public URL' },
	{ id: 'issuer', title: 'Pocket ID server' },
	{ id: 'client', title: 'login client' },
	{ id: 'owner', title: 'sign in' },
	{ id: 'connector', title: 'Claude connector' },
	{ id: 'done', title: 'done' }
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

/** The address of a step. */
export const stepUrl = (id: SetupStepId): `/setup?step=${SetupStepId}` => `/setup?step=${id}`;

/** The address of a form action of a step. The step stays in the address after the action. */
export const actionUrl = (id: SetupStepId, action: string) => `?step=${id}&/${action}`;
