import { describe, expect, it } from 'vitest';
import { createRembgRemover } from './background';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('createRembgRemover', () => {
	it('posts the image to /api/remove as the file field and gives the PNG back', async () => {
		let seen: {
			url: string;
			method?: string;
			file?: FormDataEntryValue | null;
			model?: FormDataEntryValue | null;
		} | null = null;
		const fetchFn = ((url: URL, init?: RequestInit) => {
			seen = {
				url: url.toString(),
				method: init?.method,
				file: (init?.body as FormData).get('file'),
				model: (init?.body as FormData).get('model')
			};
			return Promise.resolve(new Response(PNG, { status: 200 }));
		}) as unknown as typeof fetch;
		const remover = createRembgRemover('http://rembg:7000', 'u2net', fetchFn);
		expect(await remover.remove(Buffer.from('jpeg'))).toEqual(PNG);
		expect(seen).toMatchObject({
			url: 'http://rembg:7000/api/remove',
			method: 'POST',
			model: 'u2net'
		});
		expect(seen!.file).toBeInstanceOf(Blob);
	});

	it('throws on an error status or a body that is not a PNG', async () => {
		const bad = createRembgRemover('http://rembg:7000/', undefined, () =>
			Promise.resolve(new Response('no', { status: 500 }))
		);
		await expect(bad.remove(Buffer.from('x'))).rejects.toThrow(/500/);
		const notPng = createRembgRemover('http://rembg:7000', undefined, () =>
			Promise.resolve(new Response('hello', { status: 200 }))
		);
		await expect(notPng.remove(Buffer.from('x'))).rejects.toThrow(/PNG/);
	});
});
