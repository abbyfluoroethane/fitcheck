import { describe, expect, it } from 'vitest';
import { isStepDone, type SetupProgress } from './progress';
import { SETUP_STEPS } from './steps';

const start: SetupProgress = {
	current: 'welcome',
	complete: false,
	issuerSaved: false,
	clientSaved: false,
	ownerSignedIn: false
};
const doneIds = (progress: SetupProgress) =>
	SETUP_STEPS.filter((step) => isStepDone(step.id, progress)).map((step) => step.id);

describe('isStepDone', () => {
	it('marks nothing done at the start', () => {
		expect(doneIds(start)).toEqual([]);
	});

	it('marks a step with a setting done only when the setting is saved', () => {
		expect(doneIds({ ...start, current: 'done' })).toEqual(['welcome', 'origin', 'connector']);
		expect(doneIds({ ...start, current: 'owner', issuerSaved: true, clientSaved: true })).toEqual([
			'welcome',
			'origin',
			'issuer',
			'client'
		]);
		expect(doneIds({ ...start, ownerSignedIn: true })).toEqual(['owner']);
	});

	it('marks every step done when setup is complete', () => {
		expect(doneIds({ ...start, complete: true })).toHaveLength(SETUP_STEPS.length);
	});
});
