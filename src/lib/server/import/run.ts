// The import: turns parsed rows into items. It writes through ItemService.create only, and makes
// the locations that the Location column names through LocationService.create.

import { canonicalSection } from '../../shared/sections';
import { parseLegacyStyle } from '../../shared/styles';
import type { Category } from '../../shared/types';
import { NotImplementedError, ValidationError } from '../errors';
import { findLocation, type Location } from '../../shared/locations';
import type { ItemService } from '../items';
import type { LocationService } from '../locations';
import type { ParsedRow, ParseWarning } from './parse';

export interface ImportOptions {
	category: Category;
	/** When true, the import writes nothing. */
	dryRun?: boolean;
	/**
	 * Finds the location of a row by name, ignoring case, and makes a location for a name that it
	 * does not know. Without it, or for a row with no location, the item goes to the default.
	 */
	locations?: LocationService;
}

export type RowOutcome = 'created' | 'exists' | 'failed';

export interface RowResult {
	line: number;
	section: string;
	name: string;
	outcome: RowOutcome;
	/** The reason, for a failed row. */
	message?: string;
}

export interface ImportSummary {
	rowsRead: number;
	/** Items made. In a dry run: items that the import would make. */
	created: number;
	/** Rows skipped because the item exists already. */
	skipped: number;
	/** Rows that failed the validation. */
	failed: number;
	/** Warnings of the import step. The caller adds the warnings of the parser. */
	warnings: ParseWarning[];
	results: RowResult[];
}

const key = (name: string) => name.trim().toLowerCase();

/**
 * Imports the rows. A row is skipped when an item with the same category, section and name
 * (ignore case) exists. The import tries every row. A row that fails the validation counts as
 * failed and the next row still goes in. Any other error stops the import.
 */
export async function importRows(
	items: ItemService,
	rows: readonly ParsedRow[],
	{ category, dryRun = false, locations }: ImportOptions
): Promise<ImportSummary> {
	const summary: ImportSummary = {
		rowsRead: rows.length,
		created: 0,
		skipped: 0,
		failed: 0,
		warnings: [],
		results: []
	};
	const known = new Map<string, Set<string>>();
	let checkAvailable = true;
	let knownLocations: Location[] | null = null;

	/** The id of the location that a row names, made when it is new. Undefined: the default. */
	async function locationOf(name: string | null): Promise<string | undefined> {
		if (!name || !locations) return undefined;
		knownLocations ??= await locations.list();
		const found = findLocation(knownLocations, name);
		if (found) return found.id;
		const made = await locations.create(name);
		knownLocations.push(made);
		return made.id;
	}

	async function namesIn(section: string): Promise<Set<string>> {
		const cached = known.get(section.toLowerCase());
		if (cached) return cached;
		let names = new Set<string>();
		try {
			if (!checkAvailable) throw new NotImplementedError('items.search');
			const found = await items.search({ category, section, includeArchived: true, limit: 500 });
			names = new Set(found.map((item) => key(item.name)));
		} catch (error) {
			if (!(dryRun && error instanceof NotImplementedError)) throw error;
			if (checkAvailable) {
				checkAvailable = false;
				summary.warnings.push({
					line: 0,
					message: 'Search is not implemented. The check for items that exist already is off.'
				});
			}
		}
		known.set(section.toLowerCase(), names);
		return names;
	}

	for (const row of rows) {
		const section = canonicalSection(category, row.section);
		const base = { line: row.line, section, name: row.name };
		const names = await namesIn(section);
		if (names.has(key(row.name))) {
			summary.skipped++;
			summary.results.push({ ...base, outcome: 'exists' });
			continue;
		}
		if (!dryRun) {
			try {
				// The fit column is free text: take out the style fields that it names.
				const style = parseLegacyStyle(category, section, row.fit);
				const locationId = await locationOf(row.location);
				await items.create({
					locationId,
					category,
					section,
					name: row.name,
					color: row.color,
					colorSecondary: row.colorSecondary,
					...style.fields,
					fitNotes: style.notes,
					status: row.status,
					notes: row.notes
				});
			} catch (error) {
				if (error instanceof ValidationError) {
					summary.failed++;
					summary.results.push({ ...base, outcome: 'failed', message: error.message });
					continue;
				}
				throw error;
			}
		}
		names.add(key(row.name));
		summary.created++;
		summary.results.push({ ...base, outcome: 'created' });
	}
	return summary;
}
