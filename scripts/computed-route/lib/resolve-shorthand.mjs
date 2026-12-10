// The tie rule for a longhand setting and a shorthand setting that both paint one property on one element (lib/resolve.mjs::resolve):
// `rowGap` (row-gap) and `gap` (row-gap and column-gap) on a list, `paddingTop` and `padding` on a box. A shorthand setting writes
// one value to every longhand it paints, so it can give the draft's value only where the draft's other longhands it paints agree
// with that value, and the longhand setting gives it wherever they do not. The element's other draft longhands decide (`siblings`):
//   - one that differs at a width both state: the shorthand setting would paint it off the draft, so the longhand settings stay;
//   - every one the draft states agrees, and at least one is stated: one setting holds the whole box (the draft's 24px gap in
//     both directions is `gap`, not `gap` and `rowGap`), so the shorthand settings stay;
//   - none stated: nothing decides and the tie stays.
// Never a setting or property name: the rows' css_property and the CSS shorthand tables (lib/css-families.mjs) decide.

import { longhandsOf, canonicalName } from './css-families.mjs';

// The tied rows that remain, or `rows` unchanged when nothing decides.
// rows: the tied rows (css_property); prop: the property the draft states; perWidth: { width: value };
// siblings: the element's other draft reads, { property: { width: value } }; equal( property, a, b ): whether two values are one value;
// listed( stored ): the properties a row's css_property names.
export function shorthandTie( rows, { prop, perWidth, siblings = {}, equal, listed } ) {
	const own = new Set( longhandsOf( prop ) );
	const reach = ( r ) => new Set( listed( r.css_property ).flatMap( ( p ) => longhandsOf( canonicalName( p ) ) ) );
	const extras = ( r ) => [ ...reach( r ) ].filter( ( q ) => ! own.has( q ) );
	const wide = rows.filter( ( r ) => reach( r ).size > 0 && [ ...own ].every( ( q ) => reach( r ).has( q ) ) && extras( r ).length );
	const narrow = rows.filter( ( r ) => ! wide.includes( r ) && extras( r ).length === 0 );
	if ( ! wide.length || ! narrow.length || wide.length + narrow.length !== rows.length ) {
		return rows;
	}
	const widths = Object.keys( perWidth || {} );
	// Per wide row: the other longhands it paints that the draft states, compared with the value at each width both state.
	const states = ( r ) => extras( r ).flatMap( ( q ) => widths.filter( ( w ) => undefined !== siblings[ q ]?.[ w ] ).map( ( w ) => equal( q, siblings[ q ][ w ], perWidth[ w ] ) ) );
	if ( wide.every( ( r ) => states( r ).includes( false ) ) ) {
		return narrow;
	}
	const agreeing = wide.filter( ( r ) => states( r ).length && ! states( r ).includes( false ) );
	return agreeing.length ? agreeing : rows;
}
