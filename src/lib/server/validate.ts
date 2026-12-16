import type { z } from 'zod';
import { resolveSize, type SizeFields, type SizeInput } from '../shared/sizes';
import {
	heelClass,
	normalizeStyle,
	STYLE_FIELDS,
	type StyleField,
	type StyleValues
} from '../shared/styles';
import type { Category } from '../shared/types';
import { ValidationError } from './errors';

/** Parses `input` with a zod schema. Throws a ValidationError when the input is not valid. */
export function parseOrThrow<Schema extends z.ZodType>(
	schema: Schema,
	input: unknown
): z.output<Schema> {
	const result = schema.safeParse(input);
	if (result.success) return result.data;
	throw new ValidationError(
		result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
	);
}

/** The size fields to store after a write (resolveSize). Throws a ValidationError when they are not valid. */
export function sizeOrThrow(
	category: Category,
	section: string,
	input: SizeInput,
	current: SizeFields | null = null
): SizeFields {
	const result = resolveSize(category, section, input, current);
	if (result.ok) return result.fields;
	throw new ValidationError(result.issues);
}

/**
 * Checks the style fields that `input` sets (normalizeStyle) and gives their stored values. A
 * field that is absent stays absent. When the heel height is set and no heel class is set or
 * given, the class comes from the height (heelClass). Throws a ValidationError that names every
 * bad field, with the valid values for the category.
 */
export function stylesOrThrow(
	category: Category,
	section: string,
	input: Partial<Record<StyleField | 'fitNotes', unknown>>,
	currentHeel: string | null = null
): Partial<StyleValues> & { fitNotes?: string | null } {
	const result: Partial<Record<StyleField, string | number | null>> = {};
	const issues: { path: string; message: string }[] = [];
	for (const field of STYLE_FIELDS) {
		if (input[field] === undefined) continue;
		const check = normalizeStyle(field, input[field], category, section);
		if (check.ok) result[field] = check.value;
		else issues.push({ path: field, message: check.message });
	}
	if (issues.length > 0) throw new ValidationError(issues);
	if (typeof result.heelHeight === 'number' && result.heel === undefined && !currentHeel) {
		result.heel = heelClass(result.heelHeight);
	}
	const out = result as Partial<StyleValues> & { fitNotes?: string | null };
	if (input.fitNotes !== undefined) out.fitNotes = input.fitNotes as string | null;
	return out;
}
