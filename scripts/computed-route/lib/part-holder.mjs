// Whether the draft draws a part's text apart from the box the part sits in (a total in the page's ink inside a grey card). lib/fill-part-css.mjs
// leaves out an inherited look that equals the text round the block, which holds only while nothing between the two has a look of its own.
// Pure: a surface's located parts ({ part: { width: [ { key, styles } ] } }) in, where `key` is the element's path in the draft.
import { WIDTHS } from './fill-regap.mjs';

// The look of one property as text. A line height is its share of the font size, so two sizes of one line height are alike.
function lookOf( styles, property ) {
	const v = styles?.[ property ];
	if ( undefined === v || '' === v ) {
		return null;
	}
	const size = parseFloat( styles[ 'font-size' ] );
	return 'line-height' === property && /px$/.test( v ) && size ? ( parseFloat( v ) / size ).toFixed( 2 ) : String( v );
}

// `( part, property )`: whether the part's first copy differs at any width from the nearest read element that holds it.
export function apartFromHolder( reads ) {
	const at = new Map( WIDTHS.map( ( w ) => [ w, Object.values( reads ).flatMap( ( byWidth ) => byWidth?.[ w ] || [] ).filter( ( i ) => i.key ) ] ) );
	return ( part, property ) => WIDTHS.some( ( w ) => {
		const own = ( reads[ part ]?.[ w ] || [] )[ 0 ];
		const mine = lookOf( own?.styles, property );
		if ( ! own?.key || null === mine ) {
			return false;
		}
		const holder = at.get( w ).filter( ( i ) => String( own.key ).startsWith( `${ i.key }>` ) && null !== lookOf( i.styles, property ) ).sort( ( a, b ) => b.key.length - a.key.length )[ 0 ];
		return !! holder && lookOf( holder.styles, property ) !== mine;
	} );
}
