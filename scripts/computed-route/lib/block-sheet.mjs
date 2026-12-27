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

// Every rule's whole selector list split at the commas outside brackets.
const selectorsIn = ( css ) => [ ...css.matchAll( /([^{}]+)\{/g ) ].flatMap( ( m ) => {
	let depth = 0;
	return m[ 1 ].trim().split( /(?<=[(),])|(?=[(),])/ ).reduce( ( out, piece ) => {
		depth += '(' === piece ? 1 : ( ')' === piece ? -1 : 0 );
		',' === piece && 0 === depth ? out.push( '' ) : ( out[ out.length - 1 ] += piece );
		return out;
	}, [ '' ] );
} );

// Whether the block's stylesheet keys a rule on `[<marker>` (a motion layer's hover marker) for the element that `elements`
// name (the motion part's selector, the read slot's); where none carries a class, for any element of the block's own classes.
export function switchesOff( block, marker, elements = [], readFile = ( f ) => ( fs.existsSync( f ) ? fs.readFileSync( f, 'utf8' ) : '' ) ) {
	const css = readFile( path.join( BLOCKS_DIR, block.split( '/' ).pop(), 'style.css' ) ).replace( /\/\*[\s\S]*?\*\//g, '' );
	const classes = elements.flatMap( ( e ) => wordsOf( lastOf( String( e ?? '' ).replace( /::?[\w-]+(\([^)]*\))?/g, '' ).trim() ) ).classes ).flatMap( ( c ) => [ c, c.split( '--' )[ 0 ] ] );
	const named = new RegExp( `\\.(${ classes.length ? classes.join( '|' ) : `sgs-${ block.split( '/' ).pop() }(__[\\w-]+)?` })(?![\\w-])` );
	return selectorsIn( css ).some( ( s ) => s.includes( `[${ marker }` ) && named.test( s ) );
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

const AXIS_SIDES = { inline: [ 'left', 'right' ], block: [ 'top', 'bottom' ] };
const nothing = ( v ) => /^0(px)?$/.test( String( v ?? '' ).trim() );

// The sides a box setting paints of the part `part` in the layout the node is drawn in: a rule of the block's stylesheet under a
// root modifier the node's settings switch on (`--layout-row` for logoLayout row) may hold one axis of the part at 0 and spend the
// setting on the other (`padding-block: 0; padding-inline: var(--sgs-tile-padding)`). Returns { sides, held } (the two sides the
// setting paints and the two the block keeps at 0), or null where the setting paints every side.
export function paintedAxis( { block, part, property, attr, attributes = {}, rules = sheetOf( block ) } ) {
	const cls = wordsOf( lastOf( part ) ).classes[ 0 ];
	const name = attr.replace( /[A-Z]/g, ( c ) => `-${ c.toLowerCase() }` );
	const spent = new RegExp( `var\\(\\s*--[\\w-]*${ name }(?![\\w-])` );
	const on = ( modifier ) => Object.entries( attributes ).some( ( [ k, v ] ) => modifier === `${ /[A-Z]?[a-z0-9]+$/.exec( k )?.[ 0 ].toLowerCase() }-${ v }` );
	const drawn = ( sel ) => wordsOf( lastOf( sel ) ).classes.includes( cls ) && wordsOf( sel.slice( 0, sel.length - lastOf( sel ).length ) ).classes.some( ( c ) => c.includes( '--' ) && on( c.split( '--' )[ 1 ] ) );
	for ( const r of rules.filter( ( x ) => cls && x.selectors.some( drawn ) ) ) {
		const decls = Object.fromEntries( [ ...r.body.matchAll( /([a-z-]+)\s*:\s*([^;]+)/g ) ].map( ( m ) => [ m[ 1 ], m[ 2 ].trim() ] ) );
		for ( const [ axis, other ] of [ [ 'inline', 'block' ], [ 'block', 'inline' ] ] ) {
			if ( spent.test( decls[ `${ property }-${ axis }` ] ?? '' ) && nothing( decls[ `${ property }-${ other }` ] ) ) {
				return { sides: AXIS_SIDES[ axis ].map( ( s ) => `${ property }-${ s }` ), held: AXIS_SIDES[ other ].map( ( s ) => `${ property }-${ s }` ) };
			}
		}
	}
	return null;
}

// Every front-end script text of a block: its own view.js with every file it imports by path, and the scripts blocks share (src/shared).
const scripts = new Map();
const filesUnder = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir, { recursive: true } ).map( ( f ) => path.join( dir, String( f ) ) ).filter( ( f ) => f.endsWith( '.js' ) ) : [] );
export function frontScriptOf( block ) {
	if ( ! scripts.has( block ) ) {
		const view = path.join( BLOCKS_DIR, block.split( '/' ).pop(), 'view.js' );
		const followed = new Set( fs.existsSync( view ) ? [ view ] : [] );
		for ( const f of followed ) {
			for ( const [ , spec ] of fs.readFileSync( f, 'utf8' ).matchAll( /(?:\bfrom\s+|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+)['"]/g ) ) {
				const base = path.resolve( path.dirname( f ), spec );
				const file = [ base, `${ base }.js`, path.join( base, 'index.js' ) ].find( ( x ) => x.endsWith( '.js' ) && fs.existsSync( x ) );
				file && followed.add( file );
			}
		}
		const files = new Set( [ ...followed, ...filesUnder( path.join( BLOCKS_DIR, '..', 'shared' ) ) ] );
		scripts.set( block, [ ...files ].map( ( f ) => fs.readFileSync( f, 'utf8' ) ).join( '\n' ) );
	}
	return scripts.get( block );
}

// The custom property a block paints `prop` of the part `part` from while the page runs, or null: its own stylesheet states the property
// there from that custom property (alone or inside a calculation), and a front-end script sets it. Such a value is live data (how full a progress bar is), so what the
// draft shows is only its sample.
export function liveValue( block, part, prop, { rules = sheetOf( block ), script = frontScriptOf( block ) } = {} ) {
	const code = script.replace( /\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/[^\n]*/gm, '' );
	// Named as a string the script can hand to a setter; the argument of a read (getPropertyValue, resolveColour) sets nothing.
	const sets = ( name ) => [ ...code.matchAll( new RegExp( `['"\`]${ name }(?:['"\`]|\\$\\{)`, 'g' ) ) ].some( ( m ) => ! /\b(?:get|read|resolve)\w*\(\s*(?:[\w.]+\s*,\s*)?$/.test( code.slice( 0, m.index ) ) );
	for ( const { selectors, body } of rules ) {
		const stated = [ ...body.matchAll( new RegExp( `(?:^|;)\\s*${ prop }\\s*:([^;]*)`, 'g' ) ) ].flatMap( ( [ , value ] ) => [ ...value.matchAll( /var\(\s*(--sgs-[\w-]+)/g ) ].map( ( m ) => m[ 1 ] ) );
		const name = stated.find( sets );
		if ( name && selectors.some( ( s ) => reaches( s, part ) ) ) {
			return name;
		}
	}
	return null;
}
