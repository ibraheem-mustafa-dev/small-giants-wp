// A block's hover shadow is held by a shape setting and, beside it, a colour setting (the block paints `shape colour`), or whole in
// the shape setting (Fill writes the draft's shadow as one value there). The steps that write a hover shadow from a draft record
// share this: the colour setting is found by name in the framework DB, never guessed, and a shadow already saved whole is left.

// A colour setting beside a shadow setting, whatever the block calls it: `<shadow>Colour`, `<shadow>Color`, `<x>ColourHover`.
export const shadowColourAttr = ( attr, names ) => [ `${ attr }Colour`, `${ attr }Color`, attr.replace( /(Hover)$/, 'Colour$1' ), attr.replace( /(Hover)$/, 'Color$1' ) ].find( ( n ) => n !== attr && names.has( n ) );

const COLOUR = /(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8}\b|var\(--wp--preset--color--[\w-]+\)/i;
const TRAILING = /^(.*?)\s+((?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]{3,8})$/i;

// Whether a saved value is a whole shadow that paints something: it states its own colour and at least one length that is not zero.
export const isWholeShadow = ( v ) => 'string' === typeof v && COLOUR.test( v ) && /[1-9]/.test( v.replace( new RegExp( COLOUR.source, 'gi' ), '' ) );

// The writes of one hover shadow `value` (a single shadow with its colour last) into the shadow setting `attr` of a block whose
// setting names are `names`: { writes } (none where the saved value is already a whole shadow, or `value` is no such shadow), with
// `noColour` naming the colour settings looked for where the block has none (writing the shape alone would drop the colour).
export function hoverShadowWrites( { saved, attr, names, value } ) {
	const parts = TRAILING.exec( String( value ?? '' ).trim() );
	if ( ! parts || isWholeShadow( saved?.[ attr ] ) ) {
		return { writes: [] };
	}
	const colour = shadowColourAttr( attr, names );
	return colour
		? { writes: [ { attr, value: parts[ 1 ] }, { attr: colour, value: parts[ 2 ] } ] }
		: { writes: [], noColour: `${ attr } has no colour setting beside it (${ attr }Colour, ${ attr.replace( /(Hover)$/, 'Colour$1' ) })` };
}
