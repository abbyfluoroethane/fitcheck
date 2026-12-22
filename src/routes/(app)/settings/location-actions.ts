// The logic of the location actions of the settings screen. The route file wraps these
// functions. They take the location service and the form data, so tests need no SvelteKit event.
// Server only: the route file imports it.

import { NotFoundError, ValidationError } from '#lib/server/errors.ts';
import type { LocationService } from '#lib/server/locations.ts';

export type LocationAction =
	'createLocation' | 'renameLocation' | 'moveLocation' | 'setDefault' | 'archiveLocation';

/** The result of one action: a toast for a good one, or issues by field for the form. */
export type LocationActionResult =
	| { ok: true; action: LocationAction; message: string }
	| {
			ok: false;
			action: LocationAction;
			/** The location of the row that sent the form. */
			id: string;
			/** Field name to message: name, moveToId or _form. */
			issues: Record<string, string>;
			values: Record<string, string>;
	  };

const text = (data: FormData, name: string) => {
	const value = data.get(name);
	return typeof value === 'string' ? value : '';
};

/** Maps service issues to the fields of the settings forms. An issue with no field is _form. */
export function locationIssues(issues: readonly { path: string; message: string }[]) {
	const out: Record<string, string> = {};
	for (const issue of issues) {
		const field = issue.path === 'name' || issue.path === 'moveToId' ? issue.path : '_form';
		if (!(field in out)) out[field] = issue.message;
	}
	return out;
}

/**
 * The ids with `id` moved one place up (-1) or down (+1). The same list when it cannot move or
 * the id is not in the list.
 */
export function moveInOrder(ids: readonly string[], id: string, delta: -1 | 1): string[] {
	const from = ids.indexOf(id);
	const to = from + delta;
	if (from < 0 || to < 0 || to >= ids.length) return [...ids];
	const next = [...ids];
	[next[from], next[to]] = [next[to], next[from]];
	return next;
}

async function guard(
	action: LocationAction,
	data: FormData,
	run: () => Promise<string>
): Promise<LocationActionResult> {
	try {
		return { ok: true, action, message: await run() };
	} catch (error) {
		const fail = (issues: Record<string, string>) =>
			({
				ok: false,
				action,
				id: text(data, 'id'),
				issues,
				values: { name: text(data, 'name'), moveToId: text(data, 'moveToId') }
			}) as const;
		if (error instanceof ValidationError) return fail(locationIssues(error.issues));
		if (error instanceof NotFoundError) {
			return fail({ _form: 'That location is gone. Reload the page.' });
		}
		throw error;
	}
}

export function runLocationAction(
	locations: LocationService,
	action: LocationAction,
	data: FormData
): Promise<LocationActionResult> {
	const id = text(data, 'id');
	return guard(action, data, async () => {
		switch (action) {
			case 'createLocation': {
				const made = await locations.create(text(data, 'name'));
				return `Added ${made.name}`;
			}
			case 'renameLocation': {
				const renamed = await locations.rename(id, text(data, 'name'));
				return `Renamed to ${renamed.name}`;
			}
			case 'moveLocation': {
				const delta = text(data, 'direction') === 'up' ? -1 : 1;
				const live = await locations.list();
				const ids = live.map((entry) => entry.id);
				if (!ids.includes(id)) throw new NotFoundError('location', id);
				const moved = await locations.reorder(moveInOrder(ids, id, delta));
				const name = moved.find((entry) => entry.id === id)?.name ?? '';
				return `Moved ${name} ${delta < 0 ? 'up' : 'down'}`;
			}
			case 'setDefault': {
				const made = await locations.setDefault(id);
				return `New items go to ${made.name}`;
			}
			case 'archiveLocation': {
				const moveToId = text(data, 'moveToId');
				if (!moveToId) {
					throw new ValidationError([{ path: 'moveToId', message: 'Choose where the items go.' }]);
				}
				const { location, moved } = await locations.archive(id, moveToId);
				const target = await locations.get(moveToId);
				return moved > 0
					? `Archived ${location.name}. Moved ${moved} ${moved === 1 ? 'item' : 'items'} to ${target?.name ?? 'the other location'}`
					: `Archived ${location.name}`;
			}
		}
	});
}
