// Errors that the services throw. Callers map them to HTTP or MCP results:
// - web: NotFoundError -> error(404), ValidationError -> fail(400, { issues }).
// - MCP: both -> a tool result with isError: true and the message as text.

export class NotFoundError extends Error {
	readonly kind: 'item' | 'photo' | 'location';
	readonly id: string;

	constructor(kind: 'item' | 'photo' | 'location', id: string) {
		super(`No ${kind} with id ${id}`);
		this.name = 'NotFoundError';
		this.kind = kind;
		this.id = id;
	}
}

export interface ValidationIssue {
	/** Dot path of the field, for example "name" or "tags.0". Empty string for the whole input. */
	path: string;
	message: string;
}

export class ValidationError extends Error {
	readonly issues: ValidationIssue[];

	constructor(issues: ValidationIssue[]) {
		super(issues.map((issue) => (issue.path ? `${issue.path}: ` : '') + issue.message).join('. '));
		this.name = 'ValidationError';
		this.issues = issues;
	}
}

export class NotImplementedError extends Error {
	constructor(what: string) {
		super(`not implemented: ${what}`);
		this.name = 'NotImplementedError';
	}
}
