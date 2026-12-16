// Where a form's Submit button sits in its draft parent, and the form's `submitAlign` setting that says so (Spec 48 FR-48-57).
// A draft whose submit button is a row of its own (a div holding the note and the button) is read through the form's actions row part
// (`submit-actions`, css:justify-content -> submitAlign). A button that is a direct child of the form has no row to read, so the block's
// default (the stylesheet's end) stayed: the clone put a centred or left-aligned button at the right. The skeleton reads the place of the
// button's box in its parent's content box at each width the draft was read (`submitPlaces`), keeps it at the form
// (draftChrome.submitPlace), and Fill writes it through the setting's own values (`submitAlignOf`).
//   left    the button starts at the parent's content edge and ends before the other (a gap on the right);
//   right   it ends at the content edge and starts after the other;
//   centre  equal gaps either side, both above the tolerance;
//   full    it fills the parent: the place is unreadable, and the block stacks the button full width on a narrow form itself
//           (`stretchButtonsNarrow`), so a width at which the button fills its row says nothing against the other widths.
const TOL = 1.5;
const WIDTHS = [ 375, 768, 1440 ];
const WORDS = { left: /^(?:left|start)$/, centre: /^cent(?:re|er)$/, right: /^(?:right|end)$/ };
const px = ( v ) => ( Number.isFinite( parseFloat( v ) ) ? parseFloat( v ) : 0 );

// The place of the element `e` in its parent `parent` (inventory records with `box` and `resolved` per width) at each width both are
// drawn: { <width>: 'left' | 'centre' | 'right' | 'full' | null }, null where the gaps say none of them (an offset on both sides, or a
// button wider than the parent's content). A width where the element or its parent has no box is left out.
export function submitPlaces( e, parent ) {
	const out = {};
	for ( const w of WIDTHS ) {
		const b = e?.box?.[ w ];
		const p = parent?.box?.[ w ];
		if ( ! b || ! p || false === e.visible?.[ w ] ) {
			continue;
		}
		const r = parent.resolved?.[ w ] ?? {};
		const left = b.x - ( p.x + px( r[ 'padding-left' ] ) );
		const right = p.x + p.w - px( r[ 'padding-right' ] ) - ( b.x + b.w );
		out[ w ] = left <= TOL && right <= TOL ? 'full'
			: left > TOL && Math.abs( left - right ) <= TOL ? 'centre'
				: left <= TOL && right > TOL ? 'left'
					: right <= TOL && left > TOL ? 'right' : null;
	}
	return out;
}

// The write for the form's `submitAlign` from the places kept at the form (`places`, submitPlaces' answer), through the setting's own
// values (`values`, its enum). `current`: the value the node holds now, else the block's default (empty is the stylesheet's end).
// Widths where the button fills its row are ignored. The setting is one value for every width: the widths that name a place must agree,
// else the widest width's place is written and a note says the others differ. Returns { value, notes, unmapped }, `value` undefined
// where nothing is written (no place read, the place is the form's own, or the setting has no value for it).
export function submitAlignOf( { places = {}, values = [], current = '' } ) {
	const out = { value: undefined, notes: [], unmapped: null };
	const named = Object.entries( places ).filter( ( [ , p ] ) => [ 'left', 'centre', 'right' ].includes( p ) );
	if ( ! named.length ) {
		const odd = Object.entries( places ).filter( ( [ , p ] ) => null === p );
		odd.length && out.notes.push( `the draft's submit button sits at no edge or centre of its parent at ${ odd.map( ( [ w ] ) => w ).join( ', ' ) }, so submitAlign is not written` );
		return out;
	}
	const distinct = [ ...new Set( named.map( ( [ , p ] ) => p ) ) ];
	const widest = named.reduce( ( a, b ) => ( Number( b[ 0 ] ) > Number( a[ 0 ] ) ? b : a ) );
	const place = widest[ 1 ];
	distinct.length > 1 && out.notes.push( `the draft's submit button sits ${ named.map( ( [ w, p ] ) => `${ p } at ${ w }` ).join( ', ' ) }; submitAlign is one value for every width, so the ${ widest[ 0 ] }px place (${ place }) is written` );
	const value = ( values || [] ).find( ( v ) => WORDS[ place ].test( v ) );
	if ( ! value ) {
		out.unmapped = `sgs/form's submitAlign has no value for a button placed ${ place }`;
		return out;
	}
	// The stylesheet places the row at its end when nothing is set: a button at the end writes nothing.
	const held = '' === current ? 'end' : current;
	value !== held && ( out.value = value );
	return out;
}
