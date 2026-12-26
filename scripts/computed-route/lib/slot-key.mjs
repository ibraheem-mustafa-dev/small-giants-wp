// Finding one element of a block in a record keyed by element path (a look's `elements`, a discovered value's reads). A block that
// draws several children of one tag holds each under its own path (`div > div:nth-of-type(2)`), so a path names its own element first.
// Only a path the record does not hold is read by its shape, the positions dropped: an enclosing block's fixture repeats a child at
// positions the child's own record never saw.

// A path with its :nth-of-type steps dropped.
export const LOOSE = ( p ) => String( p ?? '' ).replace( /:nth-of-type\(\d+\)/g, '' );

// Whether the draft element named `slot` is the one a content or link setting prints at the calibrated `path`: the same steps
// with their positions dropped, and where `path` names a copy of a repeated element (`:nth-of-type(n)`), `slot`'s step is that
// copy, an unnumbered step being the first. A second button's words are never taken from the draft's only button.
const COPY = /:nth-of-type\((\d+)\)/;
export function printsAt( slot, path ) {
	const own = String( slot ?? '' );
	if ( LOOSE( own ) !== LOOSE( path ) ) {
		return false;
	}
	const steps = own.split( ' > ' );
	return String( path ?? '' ).split( ' > ' ).every( ( step, i ) => {
		const copy = COPY.exec( step )?.[ 1 ];
		return undefined === copy || copy === ( COPY.exec( steps[ i ] )?.[ 1 ] ?? '1' );
	} );
}

// The key of `slot` in `record` (an object keyed by element path): the slot itself, else the first key `shape` makes equal to it, else
// undefined. `shape` is the comparison of two paths' forms (LOOSE, or the identity where only the exact element will do).
export function keyOfSlot( record, slot, shape = LOOSE ) {
	const own = String( slot ?? '' );
	if ( Object.hasOwn( record || {}, own ) ) {
		return own;
	}
	const want = shape( own );
	return Object.keys( record || {} ).find( ( k ) => shape( k ) === want );
}
