// The handoff's own record of what is unfinished, placeholder or waiting on the client: the README section the handoff
// template names for it (.claude/claude-design-handoff/handoff-schema/README.template.md, "Open items"), read as data,
// and which draft words it names. The skeleton writer holds an element those notes name back from the rules that would
// settle it as site copy and from every score (Spec 48 §3.4), so a designer's note reaches the finaliser or its removal, never the site.
// spec is decisions structural.handoffOpenItems: { heading, stemLength, minSharedStems, minQuoteChars, reason }; a
// missing entry or field reads no items, so nothing is held back.
import fs from 'fs';
import path from 'path';

const LETTERS = /\p{L}+/gu;
const QUOTED = /"([^"]+)"|“([^”]+)”/g;
const flat = ( s ) => String( s ?? '' ).toLowerCase().replace( /\s+/g, ' ' ).trim();
const usable = ( spec ) => !! spec?.heading && Number.isInteger( spec.stemLength ) && Number.isInteger( spec.minSharedStems ) && Number.isInteger( spec.minQuoteChars );

// The stems of a text: the first stemLength letters of each word at least that long (a short word says too little).
export const stemsOf = ( text, n ) => new Set( ( String( text ?? '' ).match( LETTERS ) || [] ).filter( ( w ) => w.length >= n ).map( ( w ) => w.slice( 0, n ).toLowerCase() ) );

// The open items of a handoff folder: [{ line, text, quotes, stems }], one per clause (a line of the section split at its
// sentence and list punctuation), with the phrases it quotes; [] when the README or the section is absent.
export function openItems( folder, spec ) {
	const file = path.join( folder, 'README.md' );
	if ( ! usable( spec ) || ! fs.existsSync( file ) ) {
		return [];
	}
	const lines = fs.readFileSync( file, 'utf8' ).split( /\r?\n/ );
	const start = lines.findIndex( ( l ) => /^##\s/.test( l ) && flat( l.replace( /^##\s+/, '' ) ) === flat( spec.heading ) );
	if ( start < 0 ) {
		return [];
	}
	const out = [];
	for ( let i = start + 1; i < lines.length && ! /^##\s/.test( lines[ i ] ); i++ ) {
		// A list marker (a dash, a star or a number) is no part of the item.
		const text = lines[ i ].trim().replace( /^(?:[-*]|\d+\.)\s+/, '' );
		if ( ! text ) {
			continue;
		}
		const quotes = [ ...text.matchAll( QUOTED ) ].map( ( q ) => flat( q[ 1 ] ?? q[ 2 ] ) ).filter( ( q ) => ( q.match( /[\p{L}\p{N}]/gu ) || [] ).length >= spec.minQuoteChars );
		for ( const clause of text.split( /[.;,:()]\s+|[.;,:()]$/ ).map( ( c ) => c.trim() ).filter( Boolean ) ) {
			out.push( { line: i + 1, text: clause, quotes, stems: stemsOf( clause, spec.stemLength ) } );
		}
	}
	return out;
}

// The open item that names these words, or null: one whose quoted phrase the words hold, or a clause sharing at least
// minSharedStems stems with them.
export function openItemOf( words, items, spec ) {
	const w = flat( words );
	if ( ! w || ! items.length ) {
		return null;
	}
	const own = stemsOf( words, spec.stemLength );
	return items.find( ( it ) => it.quotes.some( ( q ) => w.includes( q ) ) ) || items.find( ( it ) => [ ...it.stems ].filter( ( s ) => own.has( s ) ).length >= spec.minSharedStems ) || null;
}
