// A page load that is made again when it failed for a reason the machine's load, not the page, explains: the load timed out, or the
// connection to the local draft server failed or was reset. A site run starts up to 32 browsers per site beside other work, and two
// readers opened the draft with one bare `page.goto` (lib/skeleton-inventory.mjs::readInventory: 12 of one run's 41 surfaces failed
// their inventory on a 90-second timeout; toast-read.mjs::readToast: a run's toast stage failed at once on `net::ERR_CONNECTION_FAILED`
// at the draft server). Anything else (a page that answers 404, a navigation aborted by the page) is thrown at the first attempt.
export const TRANSIENT = /Timeout \d+ms exceeded|net::ERR_(?:CONNECTION_(?:FAILED|RESET|REFUSED|CLOSED|TIMED_OUT)|EMPTY_RESPONSE|NETWORK_CHANGED|ADDRESS_UNREACHABLE)\b/;

// `page.goto( url, options )`, made again up to `tries - 1` times after a transient failure: the page goes to about:blank first (so a half-loaded
// document is dropped) and waits `backoffMs * attempt`. `onRetry( error, attempt )` hears of each retry; the last failure is thrown.
// `ready( page )` waits for what the load is for (an editor's own boot): its timeout is a failed load, made again the same way.
// `sleep` and `tries` are for tests; the default is two attempts.
export async function gotoRetrying( page, url, options = {}, { tries = 2, backoffMs = 1500, ready = null, onRetry = () => {}, sleep = ( ms ) => new Promise( ( r ) => setTimeout( r, ms ) ) } = {} ) {
	for ( let attempt = 1; ; attempt++ ) {
		try {
			const answer = await page.goto( url, options );
			ready && await ready( page );
			return answer;
		} catch ( e ) {
			if ( attempt >= tries || ! TRANSIENT.test( String( e?.message ) ) ) {
				throw e;
			}
			onRetry( e, attempt );
			await page.goto( 'about:blank' ).catch( () => {} );
			await sleep( backoffMs * attempt );
		}
	}
}
