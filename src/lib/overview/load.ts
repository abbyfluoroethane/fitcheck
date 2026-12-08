// The load logic of the overview screen: the category counts, the items that need attention and
// the items added last. It takes the services, so a test needs no SvelteKit event.

import { closetUrl, type ClosetState } from '../closet/filters';
import { scanItems } from '../closet/scan';
import type { Services } from '../server/services';
import type { Category, Item } from '../shared/types';

/** Items per attention group. */
export const ATTENTION_LIMIT = 6;
/** Items in the recently added list. */
export const RECENT_LIMIT = 12;

export interface OverviewCategory {
	category: Category;
	label: string;
	count: number;
	href: string;
}

export interface AttentionGroup {
	key: 'no-photo' | 'donate' | 'rarely';
	title: string;
	/** Count of all items in the group. */
	count: number;
	/** Up to ATTENTION_LIMIT items. */
	items: Item[];
	/** The closet with all items of the group. */
	href: string;
}

export interface OverviewData {
	/** Count of items that are not archived. */
	total: number;
	/** All eight categories, also those with 0 items. */
	categories: OverviewCategory[];
	/** The groups that have items. Empty when nothing needs attention. */
	attention: AttentionGroup[];
	/** The newest items first. */
	recent: Item[];
}

const newestFirst = (a: Item, b: Item) =>
	b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);

export async function loadOverview(services: Services): Promise<OverviewData> {
	const [sections, items] = await Promise.all([
		services.items.listSections(),
		scanItems(services.items)
	]);
	const sorted = [...items].sort(newestFirst);

	const group = (
		key: AttentionGroup['key'],
		title: string,
		state: Partial<ClosetState>,
		keep: (item: Item) => boolean
	): AttentionGroup => {
		const all = sorted.filter(keep);
		return {
			key,
			title,
			count: all.length,
			items: all.slice(0, ATTENTION_LIMIT),
			href: closetUrl(state)
		};
	};

	const attention = [
		group('no-photo', 'No photo', { noPhoto: true }, (item) => item.primaryPhotoId === null),
		group('donate', 'To donate', { status: 'donate' }, (item) => item.status === 'donate'),
		group('rarely', 'Rarely worn', { status: 'rarely' }, (item) => item.status === 'rarely')
	].filter((g) => g.count > 0);

	return {
		total: items.length,
		categories: sections.map(({ category, label, count }) => ({
			category,
			label,
			count,
			href: closetUrl({ category })
		})),
		attention,
		recent: sorted.slice(0, RECENT_LIMIT)
	};
}
