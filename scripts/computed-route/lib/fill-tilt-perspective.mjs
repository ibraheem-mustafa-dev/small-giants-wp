// The draft's perspective on an ancestor of a card it tilts with the pointer (Spec 48 FR-48-78, Spec 38A section 10): the tilt carries its own
// perspective (the hover state's `perspective` field, --sgs-persp-self), and a perspective rule on an ancestor is inert for it as soon as the
// clone draws a wrapper between them, so the card keeps the emitter's 800px default and its hit area sits off the painted box. The draft's value
// is written on the tilting element's own field and no rule is written on the ancestor.

// The pointer-tilting hover states of a node's motion: [ { values } ] (the hover state's values where followPointer is on).
function tilts( node ) {
	return Object.values( node?.attributes?.sgsMotion?.elements ?? {} ).map( ( e ) => e?.hover?.state?.values ).filter( ( v ) => true === v?.followPointer );
}

// The nearest node inside `rec` (breadth first through its children) that tilts with the pointer, or null.
function nearestTilt( rec, nodes, flat ) {
	let level = ( rec.children || [] ).map( ( c ) => ( 'number' === typeof c ? nodes[ c ] : c ) ).filter( Boolean );
	while ( level.length ) {
		const hit = level.find( ( n ) => tilts( flat[ n.index ] ).length );
		if ( hit ) {
			return hit;
		}
		level = level.flatMap( ( n ) => ( n.children || [] ).map( ( c ) => ( 'number' === typeof c ? nodes[ c ] : c ) ).filter( Boolean ) );
	}
	return null;
}

// Settles a `perspective` residual row on `rec` when a node inside it tilts with the pointer: writes the draft's px value as that tilt's
// perspective unless it holds one, and returns { index, value, kept } (kept: the value the tilt already held), else null.
export function tiltPerspective( { row, rec, nodes, flat } ) {
	if ( 'perspective' !== row.property || row.state ) {
		return null;
	}
	const px = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec( String( row.value ?? '' ) );
	const tilted = px ? nearestTilt( rec, nodes, flat ) : null;
	if ( ! tilted ) {
		return null;
	}
	const values = tilts( flat[ tilted.index ] )[ 0 ];
	const value = Number( px[ 1 ] );
	const kept = undefined === values.perspective ? null : values.perspective;
	null === kept && ( values.perspective = value );
	return { index: tilted.index, value, kept };
}
