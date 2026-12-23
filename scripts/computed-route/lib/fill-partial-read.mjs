// Whether Fill read an opened surface at only some of the widths the draft puts it at (opener.json, lib/fill-open.mjs). A
// surface read like that holds one width's look as that width's setting and the block's defaults everywhere else, so the site
// run builds and applies nothing from it (site-run.mjs).
import { fitsWidth } from './state-reach.mjs';

// The reason the surface is held, or null. opener: opener.json ({ widths: { [width]: verdict }, notOffered, ownBounds,
// parentBounds }) or null for a surface nothing opens. A width the draft shows no control for (notOffered), or that every one
// of the surface's own states bounds out (ownBounds), or every open state of its open-able parent (parentBounds), is not one it
// was due to be read at.
export function partialRead( opener ) {
	const widths = Object.entries( opener?.widths || {} );
	const holds = ( list, w ) => ! list?.length || list.some( ( b ) => fitsWidth( b, Number( w ) ) );
	const due = ( w ) => ! opener.notOffered?.[ w ] && holds( opener.ownBounds, w ) && holds( opener.parentBounds, w );
	const read = widths.filter( ( [ , v ] ) => v?.ok ).map( ( [ w ] ) => w );
	const unread = widths.filter( ( [ w, v ] ) => ! v?.ok && due( w ) );
	if ( ! read.length || ! unread.length ) {
		return null;
	}
	const why = unread.map( ( [ , v ] ) => v?.reason ).find( Boolean ) ?? 'it did not render';
	return `state "${ opener.state }" was read at ${ read.join( ', ' ) } only, not at ${ unread.map( ( [ w ] ) => w ).join( ', ' ) } (${ why })`;
}
