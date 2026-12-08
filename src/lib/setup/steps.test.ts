import { describe, expect, it } from 'vitest';
import {
	SETUP_STEPS,
	actionUrl,
	nextStep,
	parseStep,
	previousStep,
	stepIndex,
	stepOf,
	stepUrl
} from './steps';

describe('setup steps', () => {
	it('come in this order', () => {
		expect(SETUP_STEPS.map((step) => step.id)).toEqual([
			'welcome',
			'origin',
			'issuer',
			'client',
			'owner',
			'connector',
			'done'
		]);
	});

	it('walk forward and back', () => {
		expect(nextStep('welcome')).toBe('origin');
		expect(nextStep('done')).toBeNull();
		expect(previousStep('origin')).toBe('welcome');
		expect(previousStep('welcome')).toBeNull();
		expect(stepIndex('owner')).toBe(4);
		expect(stepOf('client').title).toBe('Login client');
	});

	it('parse only known ids', () => {
		expect(parseStep('issuer')).toBe('issuer');
		expect(parseStep('nope')).toBeNull();
		expect(parseStep(null)).toBeNull();
		expect(parseStep('')).toBeNull();
	});

	it('build addresses', () => {
		expect(stepUrl('issuer')).toBe('/setup?step=issuer');
		expect(actionUrl('client', 'saveClient')).toBe('?step=client&/saveClient');
	});
});
