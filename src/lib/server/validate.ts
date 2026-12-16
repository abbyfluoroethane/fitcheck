import type { z } from 'zod';
import { resolveSize, type SizeFields, type SizeInput } from '../shared/sizes';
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
