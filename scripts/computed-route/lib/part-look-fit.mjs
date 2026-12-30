// What a part's look is measured against before it is written: the draft box that holds the part, and the live element a setting's rule reaches.
// Pure: a surface's located parts ({ part: { width: [ { key, tag, styles } ] } }) and database rows in.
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

// How a setting's recorded rule (`recorded`, setting_placements.selector) meets the element a part's live selector names, both ending on one class:
//   - 'own': it names that element, or the part is named by its one class alone;
//   - 'over': it is a wider rule that paints the element along with others (the main button's, on the copy a bar holds);
//   - null: it is kept to another place of the block, so it never reaches the element.
// The block's own root classes stand on every selector and tell nothing apart.
export function ruleMeets( { block, selector, recorded } ) {
	const root = `sgs-${ block.split( '/' ).pop() }`;
	const classes = ( s ) => [ ...new Set( [ ...String( s ).matchAll( /\.([\w-]+)/g ) ].map( ( m ) => m[ 1 ] ) ) ].filter( ( c ) => c !== root && ! c.startsWith( `${ root }--` ) && ! c.startsWith( 'wp-block-' ) );
	const [ mine, its ] = [ classes( selector ), classes( recorded ) ];
	if ( mine.length < 2 || ! recorded || mine.every( ( c ) => its.includes( c ) ) ) {
		return 'own';
	}
	return its.every( ( c ) => mine.includes( c ) ) ? 'over' : null;
}
