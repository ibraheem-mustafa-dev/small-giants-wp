// What a block paints of its own on each of its parts, so a draft value that "paints nothing" (letters not in capitals, no background, no tap
// floor) is written where the live block would otherwise show a look of its own there. A part's reader leaves a property at its CSS initial out
// unless the part's locator lists it in `keepInitial` (data/part-locators.json); this module works that list out from the three places a live part takes
// a look from: the block's own stylesheet, the stored default of the part's setting, and the site's look for the element the block prints (its
// headings' letter spacing, the underline of a link, the body line height every element inherits). `keepInitial` stays for what neither shows (WooCommerce's own
// stylesheet). A setting the setting record places is judged against the block's measured default instead (lib/fill-part-look.mjs::buildLook).
import fs from 'node:fs';
import path from 'node:path';
import { sheetOf } from './fill-part-css.mjs';

const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const NOTHING = /^(none|normal|transparent|initial|inherit|unset|revert|revert-layer|auto|currentcolor|start|left|0+(\.0+)?[a-z%]*)$/i;
// The properties worked out here, each with the declarations that state it. Margins are left to the locators: a draft that spaces its parts with a
// gap has margins of 0, and writing those takes away a space the block draws with its own margin. So are transforms: a block's own stylesheet states one
// to hide or slide a part, not to draw it.
const LINE = ( s ) => [ 'border', 'border-width', `border-${ s }`, `border-${ s }-width`, 'border-block', `border-block-${ 'top' === s ? 'start' : 'end' }` ];
const STATED_BY = {
	'text-transform': [ 'text-transform' ],
	'letter-spacing': [ 'letter-spacing' ],
	'line-height': [ 'line-height' ],
	'font-style': [ 'font-style' ],
	'text-decoration': [ 'text-decoration', 'text-decoration-line' ],
	'text-align': [ 'text-align' ],
	'background-color': [ 'background', 'background-color' ],
	'border-radius': [ 'border-radius' ],
	'border-width': [ 'border', 'border-width', ...SIDES.flatMap( ( s ) => [ `border-${ s }`, `border-${ s }-width` ] ), 'border-block', 'border-inline' ],
	'border-top-width': LINE( 'top' ),
	'border-bottom-width': LINE( 'bottom' ),
	'box-shadow': [ 'box-shadow' ],
	padding: [ 'padding', ...SIDES.map( ( s ) => `padding-${ s }` ), 'padding-block', 'padding-inline', 'padding-block-start', 'padding-block-end', 'padding-inline-start', 'padding-inline-end' ],
	gap: [ 'gap', 'row-gap', 'column-gap' ],
	'min-height': [ 'min-height' ],
	'max-width': [ 'max-width' ],
	opacity: [ 'opacity' ],
	'background-image': [ 'background-image' ],
};
export const OWN_PAINT = Object.keys( STATED_BY );

// A declared value with every custom property read as its fallback (`var(--x, 10px)` is 10px; one with no fallback states nothing by itself).
function settled( value ) {
	let v = String( value ).replace( /!important/i, '' ).trim();
	for ( let m = /var\(\s*--[\w-]+\s*(?:,((?:[^()]|\([^()]*\))*))?\)/.exec( v ); m; m = /var\(\s*--[\w-]+\s*(?:,((?:[^()]|\([^()]*\))*))?\)/.exec( v ) ) {
		v = `${ v.slice( 0, m.index ) }${ ( m[ 1 ] ?? '' ).trim() }${ v.slice( m.index + m[ 0 ].length ) }`.trim();
	}
	return v;
}

// Whether a declared value paints something: every word of it is not a zero, a keyword for nothing, or empty. A border with no line or no width,
// an opacity of 1, a width cap of 100% and a `var()` with no fallback paint nothing. An opacity of 0 is one of the zeros: it hides a part that is closed, which is no look of it.
export function paints( property, value ) {
	const v = settled( value );
	if ( '' === v || ( 'opacity' === property && 1 === Number( v ) ) || ( 'max-width' === property && '100%' === v ) ) {
		return false;
	}
	if ( /^border-(top-|bottom-)?width$/.test( property ) ) {
		const words = v.split( /\s+/ );
		return ! words.some( ( x ) => /^(none|hidden)$/.test( x ) ) && words.some( ( x ) => /^\.?\d/.test( x ) && ! NOTHING.test( x ) );
	}
	return v.split( /\s+/ ).some( ( x ) => ! NOTHING.test( x ) );
}

const LAST = /(?:^|[\s>+~])([^\s>+~]+)$/;
const lastOf = ( sel ) => LAST.exec( sel )?.[ 1 ] ?? '';
const wordsOf = ( compound ) => ( { tag: /^[a-z][\w-]*/i.exec( compound )?.[ 0 ] ?? null, classes: [ ...compound.matchAll( /\.([\w-]+)/g ) ].map( ( m ) => m[ 1 ] ) } );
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

// The properties a block's stylesheet (sheetOf's rules) paints on a part's live selector, as a list of OWN_PAINT names.
export function sheetPaints( rules, part ) {
	const found = new Set();
	for ( const one of String( part ?? '' ).split( ',' ).map( ( s ) => s.trim() ).filter( Boolean ) ) {
		for ( const r of rules.filter( ( x ) => x.selectors.some( ( s ) => reaches( s, one ) ) ) ) {
			for ( const [ , p, v ] of r.body.matchAll( /(?:^|[;\s])([a-z-]+)\s*:\s*([^;]+)/g ) ) {
				OWN_PAINT.filter( ( q ) => STATED_BY[ q ].includes( p ) && paints( q, v ) ).forEach( ( q ) => found.add( q ) );
			}
		}
	}
	return [ ...found ];
}

// The properties a part's own settings paint while nobody has set them: a stored default that is not nothing.
export function defaultPaints( rows, part ) {
	const some = ( property, v ) => ( v && 'object' === typeof v ? Object.values( v ).some( ( x ) => some( property, x ) ) : ! [ undefined, null, '', false, true ].includes( v ) && paints( property, String( v ) ) );
	const value = ( text ) => {
		try {
			return JSON.parse( text );
		} catch {
			return text;
		}
	};
	return OWN_PAINT.filter( ( p ) => rows.some( ( r ) => part === r.css_element && p === r.css_property && ! r.css_state && some( p, value( r.default_value ) ) ) );
}

// The blocks whose elements a live selector ends on, beside `block` itself: a button printed inside an account card (`.sgs-button`) keeps the
// button block's own floor and padding.
export function blocksOn( selector, block ) {
	return [ ...new Set( wordsOf( lastOf( selector ) ).classes.map( ( c ) => /^sgs-([a-z0-9]+(?:-[a-z0-9]+)*)(?:__|--|$)/.exec( c )?.[ 1 ] ).filter( Boolean ).map( ( s ) => `sgs/${ s }` ) ) ].filter( ( b ) => b !== block );
}

// The markup a block prints, as the text of its PHP files (its own folder and its includes folder).
export function markupOf( repo, short ) {
	const plugin = path.join( repo, 'plugins', 'sgs-blocks' );
	return [ path.join( plugin, 'src', 'blocks', short ), path.join( plugin, 'includes', short ) ].filter( ( d ) => fs.existsSync( d ) )
		.flatMap( ( d ) => fs.readdirSync( d ).filter( ( f ) => f.endsWith( '.php' ) ).map( ( f ) => fs.readFileSync( path.join( d, f ), 'utf8' ) ) ).join( '\n' );
}

// The element a live selector names: the tag it ends in, else the one tag the block's markup gives its last class (null when it gives several or none).
export function tagOf( selector, markup = '' ) {
	const { tag, classes } = wordsOf( lastOf( selector ) );
	if ( tag || ! classes.length ) {
		return tag?.toLowerCase() ?? null;
	}
	const tags = new Set( [ ...markup.matchAll( /<([a-z][a-z0-9]*)\b[^<>]*?\bclass=\\?["']([^"']*)/g ) ].filter( ( [ , , list ] ) => list.split( /\s+/ ).includes( classes.at( -1 ) ) ).map( ( m ) => m[ 1 ] ) );
	return 1 === tags.size ? [ ...tags ][ 0 ] : null;
}

// The title elements that wear a heading level's look without being that tag (`Heading_Look::SELECTORS`): { selector's classes: level }.
export function headingLooks( repo ) {
	const file = path.join( repo, 'plugins', 'sgs-blocks', 'includes', 'class-heading-look.php' );
	const table = fs.existsSync( file ) ? /SELECTORS\s*=\s*array\(([\s\S]*?)\n\t\);/.exec( fs.readFileSync( file, 'utf8' ) )?.[ 1 ] ?? '' : '';
	return [ ...table.matchAll( /'([^']+)'\s*=>\s*'(h[1-6])'/g ) ].map( ( [ , selector, level ] ) => ( { classes: wordsOf( lastOf( selector.trim() ) ).classes, level } ) );
}

// The heading level a part's live selector wears, else null.
export const headingLevelOf = ( selector, looks = [] ) => {
	const mine = wordsOf( lastOf( selector ) ).classes;
	return looks.find( ( l ) => l.classes.length && l.classes.every( ( c ) => mine.includes( c ) ) )?.level ?? null;
};

// The text looks a site gives an element: its theme.json and the client's snapshot, the last winning. Body typography (`body`, each a
// `styles.typography` object) reaches every element by inheritance; `layers` (each a `styles.elements` object) gives a heading or a link its own
// over that. WordPress underlines every link itself unless the site's link look states a decoration.
const SITE_TEXT = { letterSpacing: 'letter-spacing', textTransform: 'text-transform', textDecoration: 'text-decoration', fontStyle: 'font-style', lineHeight: 'line-height' };
const INHERITED_TEXT = [ 'letterSpacing', 'textTransform', 'fontStyle', 'lineHeight' ];
export function sitePaints( tag, layers = [], body = [] ) {
	const names = /^h[1-6]$/.test( tag ?? '' ) ? [ 'heading', tag ] : 'a' === tag ? [ 'link' ] : [];
	const inherited = body.map( ( t ) => Object.fromEntries( INHERITED_TEXT.filter( ( k ) => undefined !== t?.[ k ] ).map( ( k ) => [ k, t[ k ] ] ) ) );
	const said = Object.assign( 'a' === tag ? { textDecoration: 'underline' } : {}, ...inherited, ...names.flatMap( ( n ) => layers.map( ( l ) => l?.[ n ]?.typography || {} ) ) );
	return Object.entries( SITE_TEXT ).filter( ( [ key, property ] ) => undefined !== said[ key ] && paints( property, said[ key ] ) ).map( ( [ , property ] ) => property );
}

// The live selector of a part no selector is named for: the block.json element (`elements`) whose own class is the part's BEM name
// (the setting `panelTitleFontSize` is filed under the part `panel-heading`, the class the element `panelTitle` declares).
export function declaredSelector( part, block, elements = {} ) {
	const own = `sgs-${ String( block ).split( '/' )[ 1 ] }__${ part }`;
	return Object.values( elements ).map( ( e ) => e?.selector ).find( ( s ) => 'string' === typeof s && wordsOf( lastOf( s ) ).classes.includes( own ) ) ?? null;
}

// `parts` (a locator group's) with every part's `keepInitial` widened by what the block paints there: `selectors` is { part: live selector },
// `beyond` the places its looks beyond the settings go to (data/part-live-selectors.json `beyondSettings`), `rows` the block's settings
// (lib/db.mjs::blockRows), `site` the site's element looks, `body` its body typography, `looks` the titles that wear a heading
// look (headingLooks) and `markup` the block's (sitePaints, tagOf).
export function withOwnPaint( { parts, block, selectors = {}, beyond = {}, rows = [], sheet = sheetOf, site = [], body = [], looks = [], elements = {}, markup = '' } ) {
	const rules = sheet( block );
	const placesOf = ( name ) => [ selectors[ name ] ?? declaredSelector( name, block, elements ), 'string' === typeof beyond[ name ] ? beyond[ name ] : beyond[ name ]?.selector ].filter( Boolean );
	return Object.fromEntries( Object.entries( parts ).map( ( [ name, loc ] ) => {
		const own = [ ...new Set( [ ...( loc.keepInitial || [] ), ...placesOf( name ).flatMap( ( s ) => [ ...sheetPaints( [ ...rules, ...blocksOn( s, block ).flatMap( ( b ) => sheet( b ) ) ], s ), ...( site.length || body.length ? sitePaints( headingLevelOf( s, looks ) ?? tagOf( s, markup ), site, body ) : [] ) ] ), ...defaultPaints( rows, name ) ] ) ];
		return [ name, own.length && 'object' === typeof loc ? { ...loc, keepInitial: own } : loc ];
	} ) );
}
