import type { z } from 'zod';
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
