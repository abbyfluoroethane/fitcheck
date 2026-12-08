// The approval page of the OAuth authorization code grant. The owner must be signed in: this is
// not a public path, so the hook sends a visitor to the Pocket ID login and back here.
//
// A bad client or redirect URI shows an error here and never redirects. Other problems go back
// to the client's redirect URI. The form posts the default action to this same address, so the
// query string with the request stays.

import { error, redirect } from '@sveltejs/kit';
import {
	checkAuthorizeRequest,
	errorRedirect,
	getOAuthDeps,
	issueCode,
	OAuthError,
	requestProblem,
	type AuthorizeRequest
} from '#lib/server/oauth.ts';
import type { Actions, PageServerLoad } from './$types';

function readRequest(url: URL): AuthorizeRequest {
	const q = url.searchParams;
	return {
		responseType: q.get('response_type') ?? '',
		clientId: q.get('client_id') ?? '',
		redirectUri: q.get('redirect_uri') ?? '',
		codeChallenge: q.get('code_challenge') ?? '',
		codeChallengeMethod: q.get('code_challenge_method') ?? '',
		state: q.get('state') ?? undefined
	};
}

async function checked(url: URL) {
	const request = readRequest(url);
	try {
		const client = await checkAuthorizeRequest(getOAuthDeps(), request);
		return { request, client };
	} catch (err) {
		if (err instanceof OAuthError) error(400, err.message);
		throw err;
	}
}

const PROBLEM_TEXT: Record<string, string> = {
	unsupported_response_type: 'Only response_type code is supported.',
	invalid_request: 'Send a PKCE code challenge with method S256.'
};

export const load: PageServerLoad = async ({ url }) => {
	const { request, client } = await checked(url);
	const problem = requestProblem(request);
	if (problem)
		redirect(303, errorRedirect(request, problem, PROBLEM_TEXT[problem]), { external: true });
	return {
		title: 'Connect a client',
		clientName: client.name,
		redirectHost: new URL(request.redirectUri).host
	};
};

export const actions: Actions = {
	default: async ({ url, request: http, locals }) => {
		const { request } = await checked(url);
		const problem = requestProblem(request);
		if (problem) {
			redirect(303, errorRedirect(request, problem, PROBLEM_TEXT[problem]), { external: true });
		}
		const user = locals.user;
		if (!user) error(401, 'Sign in first');
		const decision = (await http.formData()).get('decision');
		if (decision !== 'approve' && decision !== 'deny') error(400, 'Choose Approve or Deny.');
		const to =
			decision === 'approve'
				? await issueCode(getOAuthDeps(), user.sub, request)
				: errorRedirect(request, 'access_denied', 'The owner did not approve the connection.');
		redirect(303, to, { external: true });
	}
};
