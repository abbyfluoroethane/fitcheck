import { describe, expect, it } from 'vitest';
import { copiedMessage, inSentence } from './copy';

describe('inSentence', () => {
	it('keeps acronyms', () => {
		expect(inSentence('MCP URL')).toBe('MCP URL');
		expect(inSentence('Callback URL')).toBe('callback URL');
		expect(inSentence('Client ID')).toBe('client ID');
	});

	it('lowercases the first letter of a word', () => {
		expect(inSentence('Name')).toBe('name');
		expect(inSentence('New static token')).toBe('new static token');
	});
});

describe('copiedMessage', () => {
	it('names the value', () => {
		expect(copiedMessage('MCP URL')).toBe('Copied the MCP URL');
	});
});
