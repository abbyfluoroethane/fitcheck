// The closet screen. Work package A owns this file.

import { loadCloset } from '#lib/closet/load.ts';
import { CLOSET_PATH } from '#lib/closet/filters.ts';
import { getServices } from '#lib/server/services.ts';
import { CATEGORY_LABELS } from '#lib/shared/types.ts';
import type { PageMeta } from '#lib/shell/nav.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const data = await loadCloset(getServices(), url);
	const { category } = data.state;
	const meta: PageMeta = category
		? {
				title: CATEGORY_LABELS[category],
				crumbs: [{ label: 'Closet', href: CLOSET_PATH }, { label: CATEGORY_LABELS[category] }]
			}
		: { title: 'Closet', crumbs: [{ label: 'Closet' }] };
	return { ...data, ...meta };
};
