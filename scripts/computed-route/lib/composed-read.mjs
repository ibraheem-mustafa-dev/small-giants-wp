// What the draft shows in a view a composer builds from its markup (an empty list, a saved password) and the element's own
// attributes do not state: a declaration the draft's logic or one of its own variables fills, a text value the element inherits that differs from the theme's own for
// the block it becomes, and a link's or button's hover look where the draft's style sheets state one. The draft is served, the view opened by making every condition around the element true, and the
// element's computed style read at each device width, at rest and with the pointer's state forced on. Reads are saved like Fill's (lib/fill-read-cache.mjs).
// Composers run synchronously (skeleton.mjs::proposeSurface), so the browser runs in a child of this same file.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SELF = fileURLToPath( import.meta.url );
const REPO = path.resolve( path.dirname( SELF ), '..', '..', '..' );
const WIDTHS = [ 375, 768, 1440 ];
const HOLE = /^\s*\{\{\s*([\w$.]+)\s*\}\}\s*$/;

// The conditions that must hold for `element` (a lib/template-piece-account-read.mjs::templateTree or parseTemplate node) to
// be drawn: { hole: boolean }.
export function viewHoles( element ) {
	const holes = {};
	for ( let p = element; p; p = p.parent ) {
		const name = 'sc-if' === p.tag ? HOLE.exec( p.attrs?.value ?? '' )?.[ 1 ] : null;
		name && ( holes[ name ] = true );
	}
	return holes;
}

const everyNode = ( node ) => [ node, ...( node.children || [] ).flatMap( everyNode ) ];

// Where `element` stands in the draft's source: its tag, and how many elements of that tag come before it.
function markOf( element ) {
	let root = element;
	while ( root.parent ) {
		root = root.parent;
	}
	const nth = everyNode( root ).filter( ( n ) => n.tag === element.tag ).indexOf( element );
	return nth < 0 ? null : { tag: element.tag, nth };
}

// The source with `data-sgs-read` put on each marked element, counted within the draft's template (`<x-dc>`), comments aside.
export function marked( source, marks ) {
	const blank = source.replace( /<!--[\s\S]*?-->/g, ( c ) => ' '.repeat( c.length ) );
	const from = Math.max( 0, blank.indexOf( '<x-dc' ) );
	const found = marks.flatMap( ( { id, tag, nth } ) => {
		const opens = new RegExp( `<${ tag }(?=[\\s/>])`, 'gi' );
		opens.lastIndex = from;
		let at = null;
		for ( let i = 0; i <= nth; i++ ) {
			at = opens.exec( blank );
			if ( ! at ) {
				return [];
			}
		}
		return [ { at: at.index + at[ 0 ].length, id } ];
	} ).sort( ( a, b ) => b.at - a.at );
	return found.reduce( ( text, { at, id } ) => `${ text.slice( 0, at ) } data-sgs-read="${ id }"${ text.slice( at ) }`, source );
}

// Runs in the page: the properties the style sheets' own `:hover` rules set on each mark's element, and the element tagged for
// forcing. A `style-hover` (the runtime's `.scp…` rule) is the element's own attribute and is not asked here.
function hoverNames( ids ) {
	return Object.fromEntries( ids.flatMap( ( id ) => {
		const el = [ ...document.querySelectorAll( `[data-sgs-read="${ id }"]` ) ].find( ( e ) => e.getClientRects().length );
		if ( ! el ) {
			return [];
		}
		const names = new Set();
		const hits = ( selector ) => {
			try {
				return selector.includes( ':hover' ) && el.matches( selector.replace( /:hover/g, '' ).trim() || '*' );
			} catch {
				return false;
			}
		};
		const walk = ( rules ) => [ ...rules ].forEach( ( rule ) => {
			rule.cssRules && walk( rule.cssRules );
			if ( rule.selectorText && ! /^\.scp\w+:hover$/.test( rule.selectorText ) && rule.selectorText.split( ',' ).some( hits ) ) {
				[ ...rule.style ].filter( ( p ) => ! p.startsWith( '--' ) ).forEach( ( p ) => names.add( p ) );
			}
		} );
		for ( const sheet of document.styleSheets ) {
			try {
				walk( sheet.cssRules );
			} catch {
				// A sheet from another origin (a font service) holds no rule of the draft's.
			}
		}
		el.setAttribute( 'data-sgs-hover', id );
		return [ [ id, [ ...names ] ] ];
	} ) );
}

// { id: { property: hovered value } } for what a style sheet's hover changes on each mark's element, the cascade being the
// browser's: a value the element states itself stands over the sheet's and so changes nothing.
async function hoverAt( page, ids ) {
	// A movement still on its way would be read part-way.
	await page.addStyleTag( { content: '*,*::before,*::after{transition:none!important}' } );
	const names = await page.evaluate( hoverNames, ids );
	const cdp = await page.context().newCDPSession( page );
	await cdp.send( 'DOM.enable' );
	await cdp.send( 'CSS.enable' );
	const { root } = await cdp.send( 'DOM.getDocument' );
	const out = {};
	for ( const [ id, props ] of Object.entries( names ) ) {
		const selector = `[data-sgs-hover="${ id }"]`;
		const styleNow = () => page.$eval( selector, ( el, asked ) => Object.fromEntries( asked.map( ( p ) => [ p, getComputedStyle( el ).getPropertyValue( p ) ] ) ), props );
		const rest = await styleNow();
		const { nodeId } = await cdp.send( 'DOM.querySelector', { nodeId: root.nodeId, selector } );
		await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [ 'hover' ] } );
		const over = await styleNow();
		await cdp.send( 'CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] } );
		out[ id ] = { rest, over };
	}
	return out;
}

// Runs in the child: serves the draft folder and reads each mark's properties at each width. { values: { id: { property: { width: value } } },
// hovers: the same for what a style sheet's hover changes, for each link or button reached }.
export async function readView( { folder, file, holes, marks } ) {
	const { chromium } = await import( 'playwright' );
	const { serveDraft } = await import( './draft.mjs' );
	const { loadDraft } = await import( './draft-boot.mjs' );
	const { runOpeningSteps } = await import( './part-look-run.mjs' );
	const server = await serveDraft( folder, { index: file } );
	const browser = await chromium.launch();
	const values = {};
	const seen = {};
	try {
		for ( const width of WIDTHS ) {
			const page = await browser.newPage( { viewport: { width, height: 900 } } );
			const url = `${ server.url }${ encodeURIComponent( file ) }`;
			await page.route( url, async ( route ) => {
				const response = await route.fetch();
				await route.fulfill( { response, body: marked( await response.text(), marks ) } );
			} );
			await loadDraft( page, () => page.goto( url, { waitUntil: 'domcontentloaded' } ), { what: `the composed view of ${ file } at ${ width }` } );
			const why = await runOpeningSteps( page, { init: `const own = L.renderVals.bind( L ); L.renderVals = () => { const v = { ...own() }; for ( const [ name, on ] of Object.entries( ${ JSON.stringify( holes ) } ) ) { const keys = name.split( '.' ); let at = v; while ( keys.length > 1 ) { const k = keys.shift(); at = at[ k ] = { ...at[ k ] }; } at[ keys[ 0 ] ] = on; } return v; }; L.setState( {} );` } );
			if ( why ) {
				throw new Error( why );
			}
			await page.waitForSelector( '[data-sgs-read]', { state: 'attached', timeout: 5000 } ).catch( () => {} );
			// The draft's own style sheets are added by its runtime once it has mounted: a read before they apply states
			// the browser's defaults, so a sheet that never arrives fails the read.
			await page.waitForLoadState( 'networkidle', { timeout: 15000 } ).catch( () => {} );
			await page.waitForFunction( () => [ ...document.querySelectorAll( 'link[rel="stylesheet"]' ) ].every( ( l ) => l.sheet ), null, { timeout: 15000 } );
			await page.evaluate( () => document.fonts.ready );
			const read = await page.evaluate( ( asked ) => Object.fromEntries( asked.flatMap( ( { id, props } ) => {
				const el = [ ...document.querySelectorAll( `[data-sgs-read="${ id }"]` ) ].find( ( e ) => e.getClientRects().length );
				const style = el && getComputedStyle( el );
				return style ? [ [ id, Object.fromEntries( props.map( ( p ) => [ p, style.getPropertyValue( p ) ] ) ) ] ] : [];
			} ) ), marks );
			for ( const [ id, got ] of Object.entries( read ) ) {
				for ( const [ property, value ] of Object.entries( got ) ) {
					( ( values[ id ] ??= {} )[ property ] ??= {} )[ width ] = value;
				}
			}
			const asked = marks.filter( ( m ) => m.hover ).map( ( m ) => m.id );
			for ( const [ id, got ] of Object.entries( asked.length ? await hoverAt( page, asked ) : {} ) ) {
				for ( const [ property, value ] of Object.entries( got.over ) ) {
					const at = ( ( seen[ id ] ??= {} )[ property ] ??= { per: {}, moves: false } );
					at.per[ width ] = value;
					at.moves ||= value !== got.rest[ property ];
				}
				seen[ id ] ??= {};
			}
			await page.close();
		}
	} finally {
		await browser.close();
		await server.close();
	}
	const hovers = Object.fromEntries( Object.entries( seen ).map( ( [ id, props ] ) => [ id, Object.fromEntries( Object.entries( props ).filter( ( [ , at ] ) => at.moves ).map( ( [ p, at ] ) => [ p, at.per ] ) ) ] ) );
	return { values, hovers };
}

// The read of one draft file, from a child process: { values }, or { failed: why }.
function readInChild( request, tries = 2 ) {
	try {
		const out = execFileSync( process.execPath, [ SELF, JSON.stringify( request ) ], { encoding: 'utf8', timeout: 180000, maxBuffer: 1 << 24, stdio: [ 'ignore', 'pipe', 'pipe' ] } );
		return JSON.parse( out.trim().split( /\r?\n/ ).pop() );
	} catch ( e ) {
		if ( tries > 1 ) {
			return readInChild( request, tries - 1 );
		}
		return { failed: String( e.stderr ?? '' ).match( /^.*(?:Error|Timeout)\b.*$/m )?.[ 0 ].slice( 0, 200 ) ?? String( e.code ?? `the reader ended with status ${ e.status }` ) };
	}
}

const STATED = /(?:^|;)\s*([a-zA-Z-]+)\s*:\s*([^;]*)/g;
const HEADING = /^h[1-6]$/;
// A value the element's own style text does not hold: filled by the draft's logic, or a variable of the draft's own.
export const UNSTATED = /\{\{|var\(\s*--[^,)]*\)/;
// The text values an element takes from around it, which a theme sets for its own headings and body.
const THEME_KEYS = { 'line-height': 'lineHeight', 'letter-spacing': 'letterSpacing', 'font-weight': 'fontWeight', 'text-transform': 'textTransform', 'font-size': 'fontSize' };

// What the theme paints for that kind of block where nothing is saved: a heading level's typography, else the body's.
function themeValue( theme, kind, property ) {
	const key = THEME_KEYS[ property ];
	const styles = theme?.styles ?? {};
	const own = HEADING.test( kind ) ? styles.elements?.[ kind ]?.typography?.[ key ] ?? styles.elements?.heading?.typography?.[ key ] : undefined;
	return own ?? styles.typography?.[ key ] ?? { 'letter-spacing': 'normal', 'text-transform': 'none', ...( HEADING.test( kind ) ? {} : { 'font-weight': '400' } ) }[ property ];
}

// A read value and the theme's as comparable text: line height as a multiple of the size, spacing in pixels.
function comparable( property, value, size ) {
	if ( undefined === value ) {
		return null;
	}
	const text = String( value ).trim();
	const n = parseFloat( text );
	if ( 'line-height' === property ) {
		return 'normal' === text || ! Number.isFinite( n ) ? null : String( Math.round( ( /px$/.test( text ) ? n / size : n ) * 100 ) / 100 );
	}
	if ( 'letter-spacing' === property ) {
		return 'normal' === text ? '0px' : Number.isFinite( n ) ? `${ Math.round( ( /em$/.test( text ) ? n * size : n ) * 100 ) / 100 }px` : null;
	}
	if ( 'font-size' === property ) {
		return /^[\d.]+px$/.test( text ) ? text : null;
	}
	return text;
}

// The values to write for each wanted element, beyond what its own attributes state. `wanted`: [ { element, kind } ], `kind` the
// block's text element ('h2', 'p'), or null for a block whose inherited text is not asked (a button, a box, an icon).
// { values: Map( element => { property: { 375, 768, 1440 } } ), hovers: the same for a style sheet's hover look on a link or
// button, notes }. Null `ctx.draftFile`: nothing is read.
export function composedValues( ctx, wanted ) {
	const values = new Map();
	const hovers = new Map();
	const notes = [];
	if ( ! ctx?.draftFile || ! fs.existsSync( ctx.draftFile ) ) {
		return { values, hovers, notes };
	}
	const asked = wanted.filter( ( w ) => w.element ).map( ( w, id ) => {
		const stated = Object.fromEntries( [ ...String( w.element.attrs?.style ?? '' ).matchAll( STATED ) ].map( ( [ , p, v ] ) => [ p.toLowerCase(), v.trim() ] ) );
		const filled = Object.keys( stated ).filter( ( p ) => UNSTATED.test( stated[ p ] ) && ! p.startsWith( 'transition' ) && ! p.startsWith( '--' ) );
		const inherited = w.kind ? Object.keys( THEME_KEYS ).filter( ( p ) => ! ( p in stated ) && ! ( 'font' in stated ) && ( 'font-size' !== p || HEADING.test( w.kind ) ) ) : [];
		return { ...w, id, filled, inherited, hover: [ 'a', 'button' ].includes( w.element.tag ), mark: markOf( w.element ) };
	} ).filter( ( a ) => a.filled.length || a.inherited.length || a.hover );
	if ( ! asked.length ) {
		return { values, hovers, notes };
	}
	const request = {
		folder: path.dirname( ctx.draftFile ),
		file: path.basename( ctx.draftFile ),
		holes: Object.assign( {}, ...asked.map( ( a ) => viewHoles( a.element ) ) ),
		marks: asked.filter( ( a ) => a.mark ).map( ( a ) => ( { id: a.id, ...a.mark, props: [ ...new Set( [ ...a.filled, ...a.inherited, 'font-size' ] ) ], hover: a.hover } ) ),
		cache: ctx.reads ?? null,
	};
	const got = ( ctx.readView ?? readInChild )( request );
	if ( got.failed ) {
		return { values, hovers, notes: [ `${ path.basename( ctx.draftFile ) }: the composed view could not be read (${ got.failed }), so what the draft fills, inherits or states on hover in its style sheets is not written` ] };
	}
	for ( const a of asked ) {
		const read = got.values[ a.id ];
		const words = `${ a.element.tag }${ a.kind ? ` (${ a.kind })` : '' }`;
		const over = got.hovers?.[ a.id ];
		over && Object.keys( over ).length && hovers.set( a.element, over );
		if ( ! read ) {
			notes.push( `${ path.basename( ctx.draftFile ) }: the composed view's ${ words } was not found on the opened page, so what it fills, inherits or states on hover in its style sheets is not written` );
			continue;
		}
		const own = {};
		for ( const property of a.filled ) {
			WIDTHS.every( ( w ) => read[ property ]?.[ w ] ) ? ( own[ property ] = read[ property ] ) : notes.push( `${ path.basename( ctx.draftFile ) }: ${ property } of the composed view's ${ words } could not be read` );
		}
		for ( const property of a.inherited ) {
			const per = Object.fromEntries( WIDTHS.map( ( w ) => [ w, comparable( property, read[ property ]?.[ w ], parseFloat( read[ 'font-size' ]?.[ w ] ) ) ] ) );
			const theme = WIDTHS.map( ( w ) => comparable( property, themeValue( ctx.theme, a.kind, property ), parseFloat( read[ 'font-size' ]?.[ w ] ) ) );
			// A theme value that is no plain one (a clamp, a variable) cannot be compared, so nothing is written over it.
			if ( WIDTHS.every( ( w, i ) => null !== per[ w ] && null !== theme[ i ] ) && WIDTHS.some( ( w, i ) => per[ w ] !== theme[ i ] ) ) {
				own[ property ] = per;
			}
		}
		Object.keys( own ).length && values.set( a.element, own );
	}
	return { values, hovers, notes };
}

// The child's own run. Not a top-level await: the read cache's imports lead back to this module.
async function main() {
	const request = JSON.parse( process.argv[ 2 ] );
	const { openReadCache } = await import( './fill-read-cache.mjs' );
	const { cache: at, ...inputs } = request;
	const cache = openReadCache( { dir: at, folder: request.folder, log: ( line ) => process.stderr.write( `${ line }\n` ) } );
	const result = await cache.run( 'composed view', { inputs, read: () => readView( request ) } );
	process.stdout.write( `${ JSON.stringify( result ) }\n` );
}

if ( process.argv[ 1 ] && import.meta.url === pathToFileURL( process.argv[ 1 ] ).href ) {
	main().catch( ( e ) => {
		process.stderr.write( `${ e.stack || e }\n` );
		process.exit( 1 );
	} );
}
