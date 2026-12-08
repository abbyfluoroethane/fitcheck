// Moves the closet to a new state. The URL holds the state, so this is a goto.

import { goto } from '$app/navigation';
import { closetUrl, type ClosetState } from '../../closet/filters';

/**
 * Goes to the closet URL of `state`. Keeps the scroll position and the focus. SvelteKit 3 has
 * `reset: false` in place of noScroll and keepFocus.
 */
export function showCloset(state: ClosetState, options: { replace?: boolean } = {}) {
	return goto(closetUrl(state), { reset: false, ...options });
}
