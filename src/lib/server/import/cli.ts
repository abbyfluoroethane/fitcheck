// The command line side of the import. scripts/import-markdown.ts calls runCli.

import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { CATEGORIES, type Category } from '../../shared/types';
import type { ItemService } from '../items';
import type { LocationService } from '../locations';
import { ParseError, parseWardrobeMarkdown } from './parse';
import { importRows } from './run';

export const USAGE = `Usage: npm run import:markdown -- <file> --category <category> [--dry-run]

  <file>        Markdown file from Outline. One file is one category.
  --category    One of: ${CATEGORIES.join(', ')}
  --dry-run     Show what the import would do. Write nothing.`;

export interface CliIo {
	out: (line: string) => void;
	err: (line: string) => void;
}

export interface CliArgs {
	file: string;
	category: Category;
	dryRun: boolean;
}

/** Reads the arguments. Throws an Error with a plain message when they are not valid. */
export function parseCliArgs(argv: readonly string[]): CliArgs {
	const { values, positionals } = parseArgs({
		args: [...argv],
		allowPositionals: true,
		options: {
			category: { type: 'string' },
			'dry-run': { type: 'boolean', default: false }
		}
	});
	if (positionals.length !== 1) throw new Error('Give exactly one markdown file.');
	if (!values.category) throw new Error('Give a category with --category.');
	const category = CATEGORIES.find((name) => name === values.category);
	if (!category) {
		throw new Error(`Unknown category "${values.category}". Use one of: ${CATEGORIES.join(', ')}.`);
	}
	return { file: positionals[0], category, dryRun: values['dry-run'] === true };
}

/**
 * Runs the import and gives the exit code: 0 for success, 1 when a row fails or a run error
 * happens, 2 for a bad argument. `getItems` and `getLocations` run only after the arguments are
 * good. Without `getLocations`, every item goes to the default location.
 */
export async function runCli(
	argv: readonly string[],
	io: CliIo,
	getItems: () => ItemService,
	getLocations?: () => LocationService
): Promise<number> {
	let args: CliArgs;
	let text: string;
	try {
		args = parseCliArgs(argv);
		try {
			text = fs.readFileSync(args.file, 'utf8');
		} catch {
			throw new Error(`Cannot read the file "${args.file}".`);
		}
	} catch (error) {
		io.err(error instanceof Error ? error.message : String(error));
		io.err(USAGE);
		return 2;
	}

	try {
		const parsed = parseWardrobeMarkdown(text);
		const summary = await importRows(getItems(), parsed.rows, {
			...args,
			locations: getLocations?.()
		});
		const warnings = [...parsed.warnings, ...summary.warnings];

		const verb = args.dryRun ? 'would add' : 'added';
		for (const result of summary.results) {
			if (result.outcome === 'failed') {
				io.err(`Line ${result.line}: failed. ${result.message} (${result.name})`);
			} else if (args.dryRun || result.outcome === 'exists') {
				const label = result.outcome === 'exists' ? 'exists, skipped' : verb;
				io.out(`Line ${result.line}: ${label}: ${result.section} / ${result.name}`);
			}
		}
		for (const warning of warnings) {
			io.err(`Warning${warning.line ? ` (line ${warning.line})` : ''}: ${warning.message}`);
		}
		io.out(
			[
				args.dryRun ? 'Dry run. Nothing was written.' : 'Import done.',
				`Rows read: ${summary.rowsRead}`,
				`Items ${args.dryRun ? 'to make' : 'made'}: ${summary.created}`,
				`Rows skipped: ${summary.skipped}`,
				`Rows failed: ${summary.failed}`,
				`Warnings: ${warnings.length}`
			].join('\n')
		);
		return summary.failed > 0 ? 1 : 0;
	} catch (error) {
		// A plain message, not a stack trace.
		io.err(
			error instanceof ParseError || error instanceof Error
				? `Import stopped. ${error.message}`
				: `Import stopped. ${String(error)}`
		);
		return 1;
	}
}
