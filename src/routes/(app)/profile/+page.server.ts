// The profile screen: body measurements with their history, the length unit, and the current
// size in each size system. Each form posts to its own action.

import { fail } from '@sveltejs/kit';
import { ValidationError } from '#lib/server/errors.ts';
import { servicesOf } from '#lib/server/services.ts';
import {
	currentSizesFromForm,
	measurementsFromForm,
	profileIssuesToFields,
	unitFromForm
} from '#lib/profile/form.ts';
import type { ProfileUpdate } from '#lib/shared/profile.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const { profile, items } = servicesOf(locals.user);
	const [current, outgrown, wearable] = await Promise.all([
		profile.get(),
		items.count({ fitStatus: 'outgrown' }),
		items.count({ fitStatus: 'wearable' })
	]);
	const meta: PageMeta = { title: 'Profile', crumbs: [{ label: 'Profile' }] };
	return { ...meta, profile: current, counts: { outgrown, wearable } };
};

/** Runs one update and maps a refused one to the fields of the form that sent it. */
async function save(
	action: string,
	locals: App.Locals,
	data: FormData,
	update: ProfileUpdate,
	kinds: string[] = []
) {
	try {
		const result = await servicesOf(locals.user).profile.update(update);
		return { action, ok: true as const, refitted: result.refitted };
	} catch (error) {
		if (error instanceof ValidationError) {
			const values: Record<string, string> = {};
			for (const [key, value] of data.entries()) if (typeof value === 'string') values[key] = value;
			return fail(400, { action, issues: profileIssuesToFields(error.issues, kinds), values });
		}
		throw error;
	}
}

export const actions: Actions = {
	unit: async ({ request, locals }) => {
		const data = await request.formData();
		const lengthUnit = unitFromForm(data);
		if (!lengthUnit)
			return fail(400, { action: 'unit', issues: { lengthUnit: 'Choose cm or in' } });
		return save('unit', locals, data, { lengthUnit });
	},
	measure: async ({ request, locals }) => {
		const data = await request.formData();
		const update = measurementsFromForm(data);
		if (!update.addMeasurements?.length) {
			return fail(400, {
				action: 'measure',
				issues: { _form: 'Enter at least one measurement.' },
				values: {}
			});
		}
		const kinds = update.addMeasurements.map((entry) => entry.kind);
		return save('measure', locals, data, update, kinds);
	},
	removeMeasurement: async ({ request, locals }) => {
		const data = await request.formData();
		const id = data.get('id');
		return save('removeMeasurement', locals, data, {
			removeMeasurements: typeof id === 'string' && id ? [id] : []
		});
	},
	sizes: async ({ request, locals }) => {
		const data = await request.formData();
		return save('sizes', locals, data, currentSizesFromForm(data));
	},
	/** "I'm here" in the menu of a closet in the sidebar. An empty currentLocationId clears it. */
	currentLocation: async ({ request, locals }) => {
		const data = await request.formData();
		const id = data.get('currentLocationId');
		return save('currentLocation', locals, data, {
			currentLocationId: typeof id === 'string' && id !== '' ? id : null
		});
	}
};
