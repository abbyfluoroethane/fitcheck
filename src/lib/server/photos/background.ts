// Background removal for photos. fitcheck sends the image to a rembg server
// (https://github.com/danielgatis/rembg, `rembg s`) and gets a PNG with a transparent
// background back. docker-compose.yml runs rembg next to fitcheck. REMBG_URL turns it on.

export interface BackgroundRemover {
	/** Gives the image with its background removed, as PNG bytes. Throws when that fails. */
	remove(data: Buffer): Promise<Buffer>;
}

/** Time limit of one call to rembg, in milliseconds. The first call loads the model. */
export const REMBG_TIMEOUT_MS = 120_000;

/**
 * The rembg model when REMBG_MODEL is not set. rembg's own default (bria-rmbg) is a 1 GB model
 * that needs several GB of memory. isnet-general-use is 179 MB and cuts out objects well.
 */
export const DEFAULT_REMBG_MODEL = 'isnet-general-use';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * A remover that calls a rembg server: POST <baseUrl>/api/remove with the image in the
 * multipart field `file` and the model name in `model`. `fetchFn` is for tests.
 */
export function createRembgRemover(
	baseUrl: string,
	model: string = DEFAULT_REMBG_MODEL,
	fetchFn: typeof fetch = fetch,
	timeoutMs: number = REMBG_TIMEOUT_MS
): BackgroundRemover {
	const endpoint = new URL('api/remove', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
	return {
		async remove(data) {
			const form = new FormData();
			form.append('file', new Blob([new Uint8Array(data)]), 'photo');
			form.append('model', model);
			const response = await fetchFn(endpoint, {
				method: 'POST',
				body: form,
				signal: AbortSignal.timeout(timeoutMs)
			});
			if (!response.ok) {
				throw new Error(`rembg answered ${response.status} ${response.statusText}`);
			}
			const bytes = Buffer.from(await response.arrayBuffer());
			if (!bytes.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
				throw new Error('rembg did not send a PNG');
			}
			return bytes;
		}
	};
}
