// The words of a copy button and its toast. Client and server.

/**
 * A label in the middle of a sentence: "Callback URL" becomes "callback URL". Only the first letter
 * changes, and not when the first word is an acronym, so "MCP URL" stays "MCP URL".
 */
export function inSentence(label: string): string {
	const first = label.split(' ')[0] ?? '';
	if (first.length > 1 && first === first.toUpperCase() && /[A-Z]/.test(first)) return label;
	return label.charAt(0).toLowerCase() + label.slice(1);
}

/** The toast after a copy: "Copied the MCP URL". */
export const copiedMessage = (label: string) => `Copied the ${inSentence(label)}`;
