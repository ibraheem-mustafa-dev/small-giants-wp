// A calibrated default stated in the element's own font size (an icon drawn `width: 1em`) is that length only at the font size
// calibration read it at: on a node whose text is another size the block paints another length, so the recorded one is no
// evidence that a draft value equal to it needs no writing (lib/equal-context.mjs::contextDiffs kind `font-size`).
import { reaches, sheetOf } from './block-sheet.mjs';
import { longhandsOf } from './css-families.mjs';
import { keyOfSlot } from './slot-key.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

// The units measured by the element's own font size. A number of `em` is checked against the recorded length; the others
// (a glyph's height or width, the line height) depend on the font, so their being stated is enough.
const EM = /(?<![\w.-])(-?\d*\.?\d+)em\b/g;
const FONT_UNIT = /\d(ex|ch|ic|cap|lh)\b/;

// The root's and every part's selector along a slot, the element's own last: '' is the block's root class.
const chainOf = ( block, slot ) => {
	const steps = String( slot ?? '' ).split( /\s*>\s*/ ).filter( Boolean );
	return [ '', ...steps.map( ( x, i ) => steps.slice( 0, i + 1 ).join( ' > ' ) ) ].map( ( s ) => ( { slot: s, selector: s || `.sgs-${ block.split( '/' ).pop() }` } ) );
};

// The font size (px) the default `value` of `prop` at `slot` was measured at, where the block's own stylesheet states that
// default in the font size; undefined where it does not (a px default, or a rule another one overrides).
export function fontBasis( { block, cal, slot, prop, width, value, rules = sheetOf( block ) } ) {
	const px = parseFloat( value );
	if ( ! px ) {
		return undefined;
	}
	const at = String( 1920 === width ? 1440 : width );
	// The element's recorded font size, else the nearest part's above it, else the root's.
	const base = chainOf( block, slot ).reverse().map( ( p ) => parseFloat( cal?.elements?.[ keyOfSlot( cal.elements, p.slot ) ]?.[ at ]?._fs ) ).find( Boolean );
	if ( ! base ) {
		return undefined;
	}
	const { selector } = chainOf( block, slot ).at( -1 );
	const stated = rules.filter( ( r ) => r.selectors.some( ( s ) => reaches( s, selector ) ) )
		.flatMap( ( r ) => [ ...r.body.matchAll( /(?:^|[;\s])([a-z-]+)\s*:\s*([^;]+)/g ) ] )
		.filter( ( [ , p ] ) => p === prop || longhandsOf( p ).includes( prop ) );
	const relative = stated.some( ( [ , , v ] ) => FONT_UNIT.test( v ) || [ ...v.matchAll( EM ) ].some( ( [ , n ] ) => /\b(calc|min|max|clamp)\(/.test( v ) || Math.abs( Number( n ) * base - px ) <= PX_TOL ) );
	return relative ? base : undefined;
}

// Whether a write only brings back the default a font size took from the node: the draft shows that default at every
// width the write answers. Such a write is judged at the widths the default is (the tiers), never between them.
// restoredAt( slot, width ): the default the font size took there, else undefined (lib/fill-resolve-state.mjs).
export const restoresDefault = ( draft, widths, restoredAt ) => widths.length > 0 && widths.every( ( w ) => Math.abs( parseFloat( draft[ w ] ) - parseFloat( restoredAt( w ) ) ) <= PX_TOL );
