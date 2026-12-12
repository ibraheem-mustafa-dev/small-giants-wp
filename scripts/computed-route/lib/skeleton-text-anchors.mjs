// The words each text part of an element holds, when the draft's code fills a hole in one of several text parts (Spec 48 FR-48-97).
// `Baking on <b>{{ date }}</b> · with you from {{ arrive }}` has two own text parts, the literal "Baking on" and the part holding the
// hole, and the element's rendered own words ("Baking on · with you from Wed 16 Dec") are the two run together. The literal words
// of each part are anchors the rendered words must match in order, and each hole is a lazy wildcard between them, so a hole's words
// are what the anchors leave.
//
// alignOwnWords( parts, words ) -> [ string ] | null
//   parts  the raw texts of the element's non-empty text parts in document order (`{{ expr }}` holes kept);
//   words  the element's rendered own words;
//   returns, for each part, its words as rendered (a part with no hole keeps its own text, a part with holes the slice the anchors
//   left, each keeping the part's leading and trailing space), or null when the words do not follow the anchors.
import { decodeEntities } from './intake-ast.mjs';

const HOLE = /\{\{[\s\S]*?\}\}/;
const squash = ( x ) => String( x ).replace( /\s+/g, ' ' ).trim();
const escape = ( x ) => x.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' );

export function alignOwnWords( parts, words ) {
	const pattern = ( text ) => text.split( new RegExp( `(${ HOLE.source })` ) ).map( ( bit, i ) => {
		if ( i % 2 ) {
			return '.*?';
		}
		const literal = squash( decodeEntities( bit ) );
		return literal ? `${ /^\s/.test( bit ) ? '\\s*' : '' }${ literal.split( ' ' ).map( escape ).join( '\\s+' ) }${ /\s$/.test( bit ) ? '\\s*' : '' }` : '\\s*';
	} ).join( '' );
	const hit = new RegExp( `^\\s*${ parts.map( ( p ) => `(${ pattern( p ) })` ).join( '\\s*' ) }\\s*$`, 's' ).exec( squash( words ) );
	if ( ! hit ) {
		return null;
	}
	return parts.map( ( p, i ) => ( HOLE.test( p ) ? `${ /^\s/.test( p ) ? ' ' : '' }${ squash( hit[ i + 1 ] ) }${ /\s$/.test( p ) ? ' ' : '' }` : decodeEntities( p ) ) );
}
