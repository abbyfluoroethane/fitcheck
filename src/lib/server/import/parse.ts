// Parser for the markdown that Outline exports. One file is one category. A `## ` heading starts a
// section. A table under it lists the items. The parser is pure: it reads text and gives rows.

import { colorFromText } from '../../shared/colors';
import { DEFAULT_STATUS, type Status } from '../../shared/types';

export interface ParsedRow {
	/** Line number in the file, from 1. */
	line: number;
	/** The heading text. The import maps it with canonicalSection. */
	section: string;
	name: string;
	/** Empty string when the cell is empty. */
	color: string;
	colorSecondary: string | null;
	fit: string | null;
	/** The location name, from the optional Location column. Null: the default location. */
	location: string | null;
	status: Status;
	notes: string;
}

export interface ParseWarning {
	/** Line number in the file, from 1. 0 when the warning is about the whole file. */
	line: number;
	message: string;
}

export interface ParseResult {
	rows: ParsedRow[];
	warnings: ParseWarning[];
}

/** The file has a problem that the parser cannot work around. */
export class ParseError extends Error {
	readonly line: number;

	constructor(line: number, message: string) {
		super(`Line ${line}: ${message}`);
		this.name = 'ParseError';
		this.line = line;
	}
}

const KNOWN_COLUMNS = ['item', 'color', 'fit', 'location', 'status', 'notes'] as const;
type Column = (typeof KNOWN_COLUMNS)[number];

/** Splits a table line into cells. `\|` stays in the cell as a pipe. */
function splitCells(line: string): string[] {
	let text = line.trim();
	if (text.startsWith('|')) text = text.slice(1);
	if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1);
	const cells: string[] = [];
	let current = '';
	for (let i = 0; i < text.length; i++) {
		if (text[i] === '\\' && text[i + 1] === '|') {
			current += '|';
			i++;
		} else if (text[i] === '|') {
			cells.push(current);
			current = '';
		} else {
			current += text[i];
		}
	}
	cells.push(current);
	return cells.map((cell) => cell.trim());
}

const isSeparator = (cells: string[]) => cells.length > 0 && cells.every((c) => /^:?-+:?$/.test(c));

/** Removes markdown marks from one cell and gives plain text. */
export function cleanCell(cell: string): string {
	let text = cell.replace(/<br\s*\/?>/gi, ' ');
	text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
	text = text.replace(/`([^`]*)`/g, '$1');
	text = text.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/__([^_]+)__/g, '$1');
	text = text.replace(/(^|[^\w*])\*([^*\s][^*]*)\*(?![\w*])/g, '$1$2');
	text = text.replace(/(^|[^\w])_([^_\s][^_]*)_(?=[^\w]|$)/g, '$1$2');
	text = text.replace(/\\([\\`*_{}[\]()#+\-.!|~])/g, '$1');
	return text.replace(/\s+/g, ' ').trim();
}

/** Splits a color cell. The text before the first `/`, `,` or `and` is the main color. */
export function splitColor(value: string): { color: string; colorSecondary: string | null } {
	const match = /\s*(?:[/,]|\band\b)\s*/i.exec(value);
	if (!match) return { color: value, colorSecondary: null };
	const color = value.slice(0, match.index).trim();
	const rest = value.slice(match.index + match[0].length).trim();
	return { color, colorSecondary: rest || null };
}

const STATUS_WORDS: Record<string, Status> = {
	love: 'love',
	ok: 'ok',
	okay: 'ok',
	rare: 'rarely',
	rarely: 'rarely',
	donate: 'donate'
};

/** Maps a status cell by its first word. Gives null for a word that it does not know. */
export function parseStatus(value: string): Status | null {
	if (!value) return DEFAULT_STATUS;
	const word = value.split(/[\s,;:.]+/)[0].toLowerCase();
	return STATUS_WORDS[word] ?? null;
}

/**
 * Parses the markdown of one category file. Throws ParseError for a table that has no `## `
 * heading above it, and for a table with no Item column.
 */
export function parseWardrobeMarkdown(text: string): ParseResult {
	const lines = text.split(/\r\n|\r|\n/);
	const rows: ParsedRow[] = [];
	const warnings: ParseWarning[] = [];
	const warnedColumns = new Set<string>();

	let section: string | null = null;
	let columns: (Column | null)[] | null = null;
	let afterHeader = false;

	for (let index = 0; index < lines.length; index++) {
		const lineNo = index + 1;
		const line = lines[index].trim();

		const heading = /^##\s+(.*?)\s*#*\s*$/.exec(line);
		if (heading && !line.startsWith('###')) {
			section = cleanCell(heading[1]);
			columns = null;
			afterHeader = false;
			continue;
		}

		if (!line.startsWith('|')) {
			// Any other line ends the table.
			columns = null;
			afterHeader = false;
			continue;
		}

		const cells = splitCells(line);

		if (!columns) {
			if (section === null) {
				throw new ParseError(
					lineNo,
					'This table has no "## " heading above it. Add a section heading.'
				);
			}
			const names = cells.map((cell) => cleanCell(cell).toLowerCase());
			columns = names.map((name) => {
				const known = KNOWN_COLUMNS.find((column) => column === name);
				if (!known && name && !warnedColumns.has(name)) {
					warnedColumns.add(name);
					warnings.push({ line: lineNo, message: `Unknown column "${name}" skipped` });
				}
				return known ?? null;
			});
			if (!columns.includes('item')) {
				throw new ParseError(lineNo, 'The table has no "Item" column.');
			}
			afterHeader = true;
			continue;
		}

		if (afterHeader) {
			afterHeader = false;
			if (isSeparator(cells)) continue;
		}

		const values: Partial<Record<Column, string>> = {};
		columns.forEach((column, position) => {
			if (column) values[column] = cleanCell(cells[position] ?? '');
		});

		const name = values.item ?? '';
		if (!name) {
			const hasData = Object.values(values).some(Boolean);
			if (hasData) warnings.push({ line: lineNo, message: 'Row has no Item. Skipped' });
			continue;
		}

		const rawStatus = values.status ?? '';
		let status = parseStatus(rawStatus);
		if (status === null) {
			warnings.push({
				line: lineNo,
				message: `Unknown status "${rawStatus}". Used "${DEFAULT_STATUS}"`
			});
			status = DEFAULT_STATUS;
		}

		// Colors must be palette keys. A color that names none is kept in the notes.
		const split = splitColor(values.color ?? '');
		const color = colorFromText(split.color);
		const colorSecondary = colorFromText(split.colorSecondary);
		const lost: string[] = [];
		if (split.color && !color) lost.push(`Color was: ${split.color}`);
		if (split.colorSecondary && !colorSecondary)
			lost.push(`Second color was: ${split.colorSecondary}`);
		for (const text of lost)
			warnings.push({ line: lineNo, message: `${text}. Not in the palette: kept in the notes` });
		rows.push({
			line: lineNo,
			section: section as string,
			name,
			color: color ?? '',
			colorSecondary,
			fit: values.fit || null,
			location: values.location || null,
			status,
			notes: [values.notes ?? '', ...lost].filter(Boolean).join('\n')
		});
	}

	return { rows, warnings };
}
