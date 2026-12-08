// Which setup steps are done, for the step indicator. Client and server.

import { stepIndex, type SetupStepId } from './steps';

export interface SetupProgress {
	/** The step on the screen. */
	current: SetupStepId;
	complete: boolean;
	/** True when the Pocket ID server has a value. */
	issuerSaved: boolean;
	/** True when the client ID and the client secret have values. */
	clientSaved: boolean;
	/** True when the owner is signed in. */
	ownerSignedIn: boolean;
}

/**
 * True when a step is done. A step that saves a setting is done when the setting has a value.
 * A step with nothing to save is done when the visitor went past it. All steps are done when
 * setup is complete.
 */
export function isStepDone(id: SetupStepId, progress: SetupProgress): boolean {
	if (progress.complete) return true;
	switch (id) {
		case 'issuer':
			return progress.issuerSaved;
		case 'client':
			return progress.clientSaved;
		case 'owner':
			return progress.ownerSignedIn;
		case 'done':
			return false;
		default:
			return stepIndex(id) < stepIndex(progress.current);
	}
}
