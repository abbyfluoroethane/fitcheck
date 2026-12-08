// Turns a SetupOutcome into what a SvelteKit form action gives back.

import { fail, redirect } from '@sveltejs/kit';
import type { SetupOutcome } from './actions.server';

export function settle(outcome: SetupOutcome) {
	if (outcome.kind === 'redirect') redirect(303, outcome.to);
	if (outcome.kind === 'fail') return fail(400, outcome.data);
	return outcome.data;
}
