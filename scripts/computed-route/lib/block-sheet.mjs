// A block's own stylesheet as rules, and which of them reach a part at rest. A leaf module: the readers and writers of a
// block's look import it without importing each other.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BLOCKS_DIR = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', '..', '..', 'plugins', 'sgs-blocks', 'src', 'blocks' );

// Every rule of a block's stylesheet as { selectors, body }, whatever query it sits in.
const sheets = new Map();
export function sheetOf( block, readFile = ( f ) => ( fs.existsSync( f ) ? fs.readFileSync( f, 'utf8' ) : '' ) ) {
	if ( ! sheets.has( block ) ) {
		const css = readFile( path.join( BLOCKS_DIR, block.split( '/' ).pop(), 'style.css' ) ).replace( /\/\*[\s\S]*?\*\//g, '' );
		sheets.set( block, [ ...css.matchAll( /([^{}]+)\{([^{}]*)\}/g ) ].map( ( m ) => ( { selectors: m[ 1 ].split( ',' ).map( ( s ) => s.trim().replace( /^:where\(\s*|\s*\)$/g, '' ) ), body: m[ 2 ] } ) ) );
	}
	return sheets.get( block );
}

const LAST = /(?:^|[\s>+~])([^\s>+~]+)$/;
export const lastOf = ( sel ) => LAST.exec( sel )?.[ 1 ] ?? '';
export const wordsOf = ( compound ) => ( { tag: /^[a-z][\w-]*/i.exec( compound )?.[ 0 ] ?? null, classes: [ ...compound.matchAll( /\.([\w-]+)/g ) ].map( ( m ) => m[ 1 ] ) } );
// The block's own root class, plain or with a modifier: a layout the block is drawn in (a menu as tabs), which every part of it shares.
const onRoot = ( c ) => /^sgs-/.test( c ) && ! c.includes( '__' );
// A rule for a state (a hover, an attribute, an element's modifier class that is not the part's own) is no resting look of the part.
const resting = ( sel, part ) => ! /[:[]/.test( sel ) && [ ...sel.matchAll( /\.([\w-]+)/g ) ].every( ( [ , c ] ) => ! c.includes( '--' ) || onRoot( c ) || part.includes( `.${ c }` ) );

// Whether a stylesheet rule's selector reaches the element `part` (the part's live selector) names, at rest.
export function reaches( sel, part ) {
	if ( ! resting( sel, part ) ) {
		return false;
	}
	const rule = wordsOf( lastOf( sel ) );
	const mine = wordsOf( lastOf( part ) );
	if ( rule.tag && rule.tag !== mine.tag ) {
		return false;
	}
	if ( rule.classes.length ) {
		return rule.classes.every( ( c ) => mine.classes.includes( c ) );
	}
	// A rule ending in a bare tag (`.card img`) reaches a part only through the classes before it.
	const before = wordsOf( sel.slice( 0, sel.length - lastOf( sel ).length ) ).classes.filter( ( c ) => ! onRoot( c ) );
	return !! rule.tag && before.length > 0 && before.every( ( c ) => part.includes( `.${ c }` ) );
}
