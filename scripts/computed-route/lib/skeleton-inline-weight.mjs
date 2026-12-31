// The weight of a part of a sentence that a bold tag alone does not draw (Spec 48 FR-48-109). A bold tag is drawn relative to
// the words it stands in (CSS Fonts, `font-weight: bolder`), so a part the draft sets at 500 in a sentence of 400 would draw 700.
// The part keeps the tag, and the block's Custom CSS says what the tag weighs.

import { createHash } from 'node:crypto';
import { scopedCssPuts } from './scoped-css-puts.mjs';

// The weight a bold tag draws inside words of weight `around`.
export const bolder = ( around ) => ( around < 350 ? 400 : around < 550 ? 700 : Math.max( around, 900 ) );

// The one weight an inventory element is drawn at, at every width it was read in; null when it was not read or differs by width.
export function drawnWeight( e ) {
	const read = Object.values( e?.resolved ?? {} ).map( ( r ) => parseFloat( r?.[ 'font-weight' ] ) ).filter( ( v ) => v > 0 );
	return read.length && new Set( read ).size === 1 ? read[ 0 ] : null;
}

// The parts of a sentence whose bold tag needs a stated weight. m: the inventory model; kids: the children written into the
// setting; keepsBold( kid ): whether the words writer gives the kid a bold tag of its own accord; skip( kid ): a child written
// as no part (it holds every word, or no words). Returns { keys (the parts that take a tag they would not have had, or whose
// tag is given a weight), css }: empty when every tag already draws the draft's weight. Parts of different weights are told
// apart by their place among the sentence's bold tags; where one of them stands inside another child, no place names it, and
// the parts stay as they were.
export function weighedParts( m, kids, { keepsBold, skip } ) {
	const parts = [];
	const walk = ( list, direct ) => list.forEach( ( k ) => {
		if ( skip( k ) ) {
			walk( m.kids( k ), direct );
			return;
		}
		const own = 'a' === k.tag ? null : drawnWeight( k );
		const around = drawnWeight( m.byKey[ k.parentKey ] );
		const heavier = null !== own && null !== around && own > around;
		const bold = keepsBold( k );
		( bold || heavier ) && parts.push( { key: k.key, direct, weight: heavier && own !== bolder( around ) ? own : null, added: ! bold } );
		walk( m.kids( k ), false );
	} );
	walk( kids, true );
	const stated = parts.filter( ( p ) => p.weight );
	const one = new Set( parts.map( ( p ) => p.weight ) ).size === 1;
	if ( stated.length && ! one && ! parts.every( ( p ) => p.direct ) ) {
		return { keys: new Set(), css: '' };
	}
	const css = one ? ( stated.length ? `& strong { font-weight: ${ stated[ 0 ].weight }; }` : '' ) : parts.map( ( p, i ) => ( p.weight ? `& strong:nth-of-type(${ i + 1 }) { font-weight: ${ p.weight }; }` : '' ) ).filter( Boolean ).join( ' ' );
	return { keys: new Set( parts.filter( ( p ) => p.added || p.weight ).map( ( p ) => p.key ) ), css };
}

// The settings that say the weight on a block: `css` added to the Custom CSS `held` (the block's other settings, a decision's
// included) already has, with its scope key and its label; {} when there is no line to add. key: tells the block apart.
export function weightSettings( css, key, held = {} ) {
	const index = createHash( 'sha1' ).update( key ).digest( 'hex' ).slice( 0, 11 );
	const puts = css ? scopedCssPuts( { attributes: held }, { css, label: 'The weight of the bold words', index, why: 'bold words' } ) : [];
	return Object.fromEntries( puts.map( ( p ) => [ p.attr, p.value ] ) );
}
