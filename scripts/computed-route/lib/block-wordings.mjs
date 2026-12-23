// The words a block says of its own accord, read from its source (Spec 48 FR-48-7, for lib/draft-wordings.mjs's report): a
// block.json default the saved content leaves unset, and the fixed strings of its render.php, the PHP of its own that file
// requires (not the helpers many files share; with the block's own includes folder) and its view scripts with what they import. A wording found here shows on the page
// without any setting holding it. Read only, never run; comments are not read.
import fs from 'node:fs';
import path from 'node:path';

const PHP_TOKENS = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|#(?!\[)[^\n]*|'((?:\\[\s\S]|[^'\\])*)'|"((?:\\[\s\S]|[^"\\])*)"/g;
const JS_TOKENS = /\/\*[\s\S]*?\*\/|(?<![:\\])\/\/[^\n]*|'((?:\\[\s\S]|[^'\\\n])*)'|"((?:\\[\s\S]|[^"\\\n])*)"|`((?:\\[\s\S]|[^`\\])*)`/g;
// printf places, `{token}`s and template-literal parts are all words the run fills in.
const FILLED = /%(?:\d+\$)?[sd]|\$\{[^}]*\}|\{\$?\w+\}|\$\w+/g;

// The pieces of one source string: what stands between its tags.
const pieces = ( s ) => String( s ).replace( /\\(['"`])/g, '$1' ).replace( FILLED, '%s' ).split( /<[^>]*>/ ).concat( String( s ).replace( FILLED, '%s' ).replace( /<[^>]*>/g, ' ' ) );

const quoted = ( code, tokens ) => [ ...code.matchAll( tokens ) ].flatMap( ( m ) => m.slice( 1 ).filter( ( s ) => undefined !== s ) );

// The strings of one PHP file: its quoted strings, and the text its markup holds outside the PHP tags.
export const phpStrings = ( text ) => text.split( /(<\?(?:php|=)[\s\S]*?(?:\?>|$))/ ).flatMap( ( part ) => ( part.startsWith( '<?' ) ? quoted( part, PHP_TOKENS ).flatMap( pieces ) : pieces( part ) ) );
export const jsStrings = ( text ) => quoted( text, JS_TOKENS ).flatMap( pieces );

const read = ( file ) => ( fs.existsSync( file ) && fs.statSync( file ).isFile() ? fs.readFileSync( file, 'utf8' ) : null );
const listed = ( dir, keep ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir ).filter( keep ).map( ( f ) => path.join( dir, f ) ) : [] );

// A file and every file it names, once each. `next( file, text )`: the files one file names.
function closure( starts, next ) {
	const seen = new Map();
	const queue = [ ...starts ];
	while ( queue.length ) {
		const file = path.resolve( queue.shift() );
		const text = seen.has( file ) ? null : read( file );
		if ( null !== text ) {
			seen.set( file, text );
			queue.push( ...next( file, text ) );
		}
	}
	return [ ...seen.values() ];
}

const namedIn = ( plugin, file, text ) => [ ...text.matchAll( /(?:require|include)(?:_once)?\b[^;]*?'\/?([\w./-]+\.php)'/g ) ].map( ( m ) => path.resolve( m[ 1 ].startsWith( 'includes/' ) ? path.join( plugin, m[ 1 ] ) : path.join( path.dirname( file ), m[ 1 ] ) ) );

// How many of the plugin's PHP files name each file. A file named by more than SHARED_BY of them is a shared helper, whose
// strings are no one block's words.
const SHARED_BY = 3;
const counted = new Map();
function namedBy( plugin ) {
	if ( ! counted.has( plugin ) ) {
		const under = ( dir ) => ( fs.existsSync( dir ) ? fs.readdirSync( dir, { withFileTypes: true } ).flatMap( ( e ) => ( e.isDirectory() ? under( path.join( dir, e.name ) ) : [ path.join( dir, e.name ) ] ) ) : [] );
		const count = new Map();
		[ ...under( path.join( plugin, 'src', 'blocks' ) ), ...under( path.join( plugin, 'includes' ) ) ].filter( ( f ) => f.endsWith( '.php' ) ).forEach( ( f ) => new Set( namedIn( plugin, f, fs.readFileSync( f, 'utf8' ) ) ).forEach( ( n ) => count.set( n, ( count.get( n ) ?? 0 ) + 1 ) ) );
		counted.set( plugin, count );
	}
	return counted.get( plugin );
}
const phpNamed = ( plugin, slug ) => ( file, text ) => namedIn( plugin, file, text ).filter( ( n ) => ( namedBy( plugin ).get( n ) ?? 0 ) <= SHARED_BY || path.relative( plugin, n ).split( /[\\/.-]/ ).includes( slug ) );
const jsNamed = ( file, text ) => [ ...text.matchAll( /\bimport\b[^'"]*?['"](\.[^'"]+)['"]/g ) ].flatMap( ( m ) => {
	const at = path.resolve( path.dirname( file ), m[ 1 ] );
	return [ at, `${ at }.js`, path.join( at, 'index.js' ) ];
} );

// The strings one block's PHP and view scripts hold, and its attributes' string defaults by attribute name.
export function blockSource( plugin, name ) {
	const slug = String( name ).replace( /^sgs\//, '' );
	const dir = path.join( plugin, 'src', 'blocks', slug );
	const json = read( path.join( dir, 'block.json' ) );
	if ( null === json ) {
		return null;
	}
	const defaults = {};
	const worded = ( v ) => ( 'string' === typeof v ? pieces( v ) : Object.values( v && 'object' === typeof v ? v : {} ).flatMap( worded ) );
	Object.entries( JSON.parse( json ).attributes || {} ).forEach( ( [ attr, spec ] ) => {
		const said = worded( spec.default );
		said.length && ( defaults[ attr ] = said );
	} );
	const php = closure( [ path.join( dir, 'render.php' ), ...listed( path.join( plugin, 'includes', slug ), ( f ) => f.endsWith( '.php' ) ) ], phpNamed( plugin, slug ) );
	const js = closure( listed( dir, ( f ) => /^view[\w-]*\.js$/.test( f ) ), jsNamed );
	return { fixed: [ ...php.flatMap( phpStrings ), ...js.flatMap( jsStrings ) ], defaults };
}

// The sgs blocks the saved route output places, and for each the attributes every one of its nodes sets (a default every
// node overrides is never shown). `values`: the parsed JSON documents.
export function placedBlocks( values ) {
	const out = new Map();
	const place = ( name, set ) => out.set( name, out.has( name ) && out.get( name ) && set ? new Set( [ ...out.get( name ) ].filter( ( a ) => set.has( a ) ) ) : ( out.has( name ) ? null : set ) );
	const walk = ( v ) => {
		if ( 'string' === typeof v ) {
			[ ...v.matchAll( /<!--\s*wp:(sgs\/[\w-]+)/g ) ].forEach( ( m ) => place( m[ 1 ], null ) );
		} else if ( v && 'object' === typeof v ) {
			const name = v.name ?? v.blockName;
			'string' === typeof name && /^sgs\/[\w-]+$/.test( name ) && place( name, new Set( Object.keys( v.attributes ?? v.attrs ?? {} ) ) );
			Object.values( v ).forEach( walk );
		}
	};
	values.forEach( walk );
	return out;
}

// [ { block, words: [ string ] } ] for every placed block the plugin holds a source of.
export function blockWords( { plugin, values } ) {
	return [ ...placedBlocks( values ) ].flatMap( ( [ block, overridden ] ) => {
		const source = blockSource( plugin, block );
		if ( ! source ) {
			return [];
		}
		const shown = Object.entries( source.defaults ).filter( ( [ attr ] ) => ! overridden?.has( attr ) ).flatMap( ( [ , said ] ) => said );
		return [ { block, words: [ ...source.fixed, ...shown ] } ];
	} );
}
