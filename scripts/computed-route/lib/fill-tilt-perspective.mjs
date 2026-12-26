// The draft's perspective on an ancestor of a card it tilts with the pointer (Spec 48 FR-48-78, Spec 38A section 10): the tilt carries its own
// perspective (the hover state's `perspective` field, --sgs-persp-self), and a perspective rule on an ancestor is inert for it as soon as the
// clone draws a wrapper between them, so the card keeps the emitter's 800px default and its hit area sits off the painted box. The draft's value
// is written on the tilting element's own field and no rule is written on the ancestor. Where the draft gives it to the card's parent and the
// card's block sits directly inside that parent's block, the field is also put on the parent (`perspectiveOn: parent`), so the cards share one
// viewpoint as the draft's do.

// The pointer-tilting hover states of a node's motion: [ { values } ] (the hover state's values where followPointer is on).
function tilts( node ) {
	return Object.values( node?.attributes?.sgsMotion?.elements ?? {} ).map( ( e ) => e?.hover?.state?.values ).filter( ( v ) => true === v?.followPointer );
}

// Every node inside `rec` (its children and theirs, breadth first) that tilts with the pointer: a wrapper over three tilting cards
// holds the perspective of all three, so every one of them is a tilt the draft's value belongs to.
function tiltingBelow( rec, nodes, flat ) {
	const found = [];
	let level = ( rec.children || [] ).map( ( c ) => ( 'number' === typeof c ? nodes[ c ] : c ) ).filter( Boolean );
	while ( level.length ) {
		found.push( ...level.filter( ( n ) => tilts( flat[ n.index ] ).length ) );
		level = level.flatMap( ( n ) => ( n.children || [] ).map( ( c ) => ( 'number' === typeof c ? nodes[ c ] : c ) ).filter( Boolean ) );
	}
	return found;
}

// How many elements enclose a node's draft element (the skeleton's fingerprint), or null for a node that reads none.
const depth = ( rec ) => rec?.node?.draftFingerprint?.parentTags?.length ?? null;

// Whether `card` shares `rec`'s viewpoint: the draft element `rec` reads is the card's draft parent, and the card is a
// block printed straight into `rec`'s block (where `perspectiveOn: parent` puts the value: an SGS block's child).
const sharesViewpoint = ( rec, card, nodes ) => String( rec.name ).startsWith( 'sgs/' )
	&& ( rec.children || [] ).some( ( c ) => ( 'number' === typeof c ? nodes[ c ] : c ) === card )
	&& null !== depth( rec ) && depth( card ) === depth( rec ) + 1;

// Settles a `perspective` residual row on `rec` when nodes inside it tilt with the pointer: writes the draft's px value as the
// perspective of every tilting element of every such node, unless that tilt already holds one, and returns
// { value, tilts: [ { index, kept, shared? } ] } (kept: the value the node's tilt already held, else null; shared: the value
// sits on the node's parent), else null.
export function tiltPerspective( { row, rec, nodes, flat } ) {
	if ( 'perspective' !== row.property || row.state ) {
		return null;
	}
	const px = /^\s*(\d+(?:\.\d+)?)px\s*$/.exec( String( row.value ?? '' ) );
	const tilted = px ? tiltingBelow( rec, nodes, flat ) : [];
	if ( ! tilted.length ) {
		return null;
	}
	const value = Number( px[ 1 ] );
	return {
		value,
		tilts: tilted.map( ( n ) => {
			const shared = sharesViewpoint( rec, n, nodes );
			const held = tilts( flat[ n.index ] ).map( ( values ) => {
				const kept = undefined === values.perspective ? null : values.perspective;
				null === kept && ( values.perspective = value );
				shared && value === values.perspective && undefined === values.perspectiveOn && ( values.perspectiveOn = 'parent' );
				return kept;
			} );
			return { index: n.index, kept: held[ 0 ], ...( shared ? { shared } : {} ) };
		} ),
	};
}
