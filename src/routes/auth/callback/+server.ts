// The OIDC callback. Work package D owns this file.

import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { completeLogin } from '#lib/server/auth.ts';

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const GET: RequestHandler = async (event) => {
	let returnTo: string;
	try {
		({ returnTo } = await completeLogin(event));
	} catch (err) {
		const message = err instanceof Error ? err.message : 'The login failed.';
		const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Login failed</title>
<style>:root{color-scheme:dark light}body{font-family:system-ui,sans-serif;margin:0;padding:2rem}
h1{font-weight:300;font-size:2rem;margin:0 0 1rem}</style></head>
<body><h1>Login failed</h1><p>${escapeHtml(message)}</p><p><a href="/auth/login">Try again</a></p></body></html>`;
		return new Response(html, {
			status: 400,
			headers: { 'content-type': 'text/html; charset=utf-8' }
		});
	}
	redirect(303, returnTo);
};
