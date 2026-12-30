// A draft alignment on a row: which rows state a word no setting holds, what the row's children need, and whether the block's
// box and the draft's apply `align-items` the same way. Used by the residual Custom CSS writer (lib/fill-residual-css.mjs).
import { canonicalName } from './css-families.mjs';

export const ALIGN = /^(justify-content|align-items|align-content|justify-items|align-self|justify-self)$/;
// The box alignment a row's children each set for themselves: a row written for the property is written on its direct children too.
export const CHILD_ALIGN = { 'align-items': 'align-self', 'justify-items': 'justify-self' };
// The words CSS box alignment takes. A setting whose choices are all of these is a list of alignment words; one that holds a word
// of its own (`first-line`) chooses the block's own layout, so a CSS word it lacks is not a gap in that list.
const ALIGN_WORD = /^(normal|stretch|center|start|end|self-start|self-end|flex-start|flex-end|left|right|(first |last )?baseline|space-(between|around|evenly))$/;

// An alignment word the setting named for it cannot paint: its list of alignment words lacks it, so no setting holds it. `normal`
// is the initial value, so it states no alignment and stays the setting's gap. `values`: the row's stated values.
export function unlistedAlignment( row, values ) {
	const [ , held, allowed ] = /^shape: \S+ holds (.*); none paints | is not one of (.*?)(?: at \d.*)?$/.exec( String( row.reason ?? '' ) ) ?? [];
	const list = String( held ?? allowed ?? '' ).split( ',' ).map( ( x ) => x.trim() ).filter( Boolean );
	return ALIGN.test( canonicalName( row.property ) ) && list.length > 0 && list.every( ( x ) => ALIGN_WORD.test( x ) )
		&& values.every( ( v ) => 'normal' !== String( v ).trim() );
}

// The way `align-items` acts in a box: down the page on a grid and a flex row, across it on a flex column. Null where the box is
// neither, or a flex box whose direction is not known.
const alignAxis = ( display, direction ) => {
	const d = String( display ?? '' );
	if ( /grid$/.test( d ) ) {
		return 'down';
	}
	const flow = /flex$/.test( d ) ? /^(row|column)/.exec( String( direction ?? '' ) )?.[ 1 ] : undefined;
	return flow ? { row: 'down', column: 'across' }[ flow ] : null;
};

// draft: the draft element's styles. block: the block's default paint of its box, by property.
export function sameAlignAxis( draft, block ) {
	const axis = alignAxis( draft.display, draft[ 'flex-direction' ] );
	return null !== axis && axis === alignAxis( block( 'display' ), block( 'flex-direction' ) );
}
