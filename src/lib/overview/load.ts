// The load logic of the overview screen: the items added last, the categories with a cover photo
// and a count, and the items that need attention. It takes the services, so a test needs no SvelteKit event.

import { closetUrl, itemCount, type ClosetState } from '../closet/filters';
import { scanItems } from '../closet/scan';
import type { Services } from '../server/services';
import type { Category, Item } from '../shared/types';

/** Items per attention group: the thumbnails of its row. */
export const ATTENTION_LIMIT = 3;
/** Items in the recently added list. */
export const RECENT_LIMIT = 12;

export interface OverviewCategory {
	category: Category;
	label: string;
	count: number;
	href: string;
	/**
	 * The photo of the newest item with a photo in the category, preferring one that is not in
	 * the recently added list. Null when no item of the category has a photo.
	 */
	coverPhotoId: string | null;
}

export interface AttentionGroup {
	key: 'no-photo' | 'donate' | 'rarely';
	/** A short sentence with the count, like "10 items have no photo". */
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
		title: (count: number) => string,
		state: Partial<ClosetState>,
		keep: (item: Item) => boolean
	): AttentionGroup => {
		const all = sorted.filter(keep);
		return {
			key,
			title: title(all.length),
			count: all.length,
			items: all.slice(0, ATTENTION_LIMIT),
			href: closetUrl(state)
		};
	};

	const attention = [
		group(
			'no-photo',
			(n) => `${itemCount(n)} ${n === 1 ? 'has' : 'have'} no photo`,
			{ noPhoto: true },
			(item) => item.primaryPhotoId === null
		),
		group(
			'donate',
			(n) => `${itemCount(n)} to donate`,
			{ status: 'donate' },
			(item) => item.status === 'donate'
		),
		group(
			'rarely',
			(n) => `${itemCount(n)} rarely worn`,
			{ status: 'rarely' },
			(item) => item.status === 'rarely'
		)
	].filter((g) => g.count > 0);

	const recent = sorted.slice(0, RECENT_LIMIT);
	const inRecent = new Set(recent.map((item) => item.id));
	const cover = (category: Category) => {
		const withPhoto = sorted.filter(
			(item) => item.category === category && item.primaryPhotoId !== null
		);
		return (
			(withPhoto.find((item) => !inRecent.has(item.id)) ?? withPhoto[0])?.primaryPhotoId ?? null
		);
	};

	return {
		total: items.length,
		categories: sections.map(({ category, label, count }) => ({
			category,
			label,
			count,
			href: closetUrl({ category }),
			coverPhotoId: cover(category)
		})),
		attention,
		recent
	};
}
