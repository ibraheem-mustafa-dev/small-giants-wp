// Finding one element of a block in a record keyed by element path (a look's `elements`, a discovered value's reads). A block that
// draws several children of one tag holds each under its own path (`div > div:nth-of-type(2)`), so a path names its own element first.
// Only a path the record does not hold is read by its shape, the positions dropped: an enclosing block's fixture repeats a child at
// positions the child's own record never saw.

// A path with its :nth-of-type steps dropped.
export const LOOSE = ( p ) => String( p ?? '' ).replace( /:nth-of-type\(\d+\)/g, '' );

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
