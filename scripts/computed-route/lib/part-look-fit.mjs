// What a part's look is measured against before it is written: the draft box that holds the part.
// Pure: a surface's located parts ({ part: { width: [ { key, tag, styles } ] } }) in.
import { WIDTHS } from './fill-regap.mjs';

const CONTROLS = new Set( [ 'a', 'button', 'input', 'select', 'textarea' ] );

// `( look )`: whether a pointer shape is the draft element's own, for the writer to state. One carried from the read box that holds the part is
// written on that box, and the plain arrow is what the browser gives a label and its words. A control has the hand of its own on the live page too (a link by the browser, a button by the site's sheets), as has every
// part of a block that is not ours, whose own sheet draws its pointers and is never read here. Every other look passes.
export function ownPointer( { block, reads } ) {
	return ( { part, property } ) => 'cursor' !== property || ( block.startsWith( 'sgs/' ) && WIDTHS.some( ( w ) => {
		const own = ( reads[ part ]?.[ w ] || [] )[ 0 ];
		const shape = String( own?.styles?.cursor ?? '' );
		if ( [ '', 'default' ].includes( shape ) || CONTROLS.has( own.tag ) ) {
			return false;
		}
		const holder = Object.values( reads ).flatMap( ( byWidth ) => byWidth?.[ w ] || [] ).filter( ( i ) => i.key && String( own.key ?? '' ).startsWith( `${ i.key }>` ) && i.styles?.cursor ).sort( ( a, b ) => b.key.length - a.key.length )[ 0 ];
		return holder?.styles.cursor !== shape;
	} ) );
}
