// How draft-live-walk.mjs goes through its widths. Each width has its own browser contexts, so on a site on this machine they are walked side by
// side. A hosted site is walked one width after another: its edge answers a burst of automated loads with a 403.
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export const isLocalOrigin = ( origin ) => LOCAL.test( origin );

// walk( width ) for every width, resolved in width order. `liveOrigin` is the live site's origin. A width that fails fails the walk once every
// started width has ended, so no page is closed under a running read.
export async function widthLanes( widths, liveOrigin, walk ) {
	if ( ! LOCAL.test( liveOrigin ) ) {
		const out = [];
		for ( const width of widths ) {
			out.push( await walk( width ) );
		}
		return out;
	}
	const ended = await Promise.allSettled( widths.map( walk ) );
	const failed = ended.find( ( e ) => 'rejected' === e.status );
	if ( failed ) {
		throw failed.reason;
	}
	return ended.map( ( e ) => e.value );
}
