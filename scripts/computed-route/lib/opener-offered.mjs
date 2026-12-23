// The widths at which a visitor to the draft can open a state-driven surface (Spec 48 section 3.6). Fill and the walker open such a surface by
// setting its state, which works at any width; a mega panel whose bar gives way to the drawer below 1060px is then shown at 375 although no visitor
// ever sees it there, and the clone, which is opened through its own control, rightly shows nothing. A width is not applicable when the draft's
// page at rest shows none of the controls that open the surface, and every one of them is shown at another width, so the width alone takes them
// away. The answer is read from the code and from the rendered page:
// - the surface's opening writes are the values its opener's ways set (lib/fill-open.mjs::stateOpener), less the empty ones when another is set;
// - a control is a template element with a binding naming a function that COULD make one of those writes (lib/intake-pagemap-flow-openers.mjs::
//   fnWrites, loose: every side of a condition, and any value the code does not give), outside the surface itself, and not one the page map
//   turns into an ordinary link (R153, lib/opener-made-links.mjs: a footer link to the page that the header's panel reaches);
// - the page at rest, before the surface is opened, says which controls are shown at each width (controlsInPage).
// Anything that could open it and is not seen at rest leaves every width applicable: a control inside a closed surface or on another page, the
// component's own start or update, another component writing this one's state, a logic that does not parse.
import fs from 'node:fs';
import { serveInternet } from './draft-internet.mjs';
import { parseExpression } from '@babel/parser';
import { classMethod, loadDraft } from './intake-ast.mjs';
import { loadDraft as loadDraftPage } from './draft-boot.mjs';
import { controlsMadeLinks } from './opener-made-links.mjs';
import { quietAfter } from '../../parity/lib/devtools.mjs';
import { UNKNOWN, dcLogicName, fnWrites, handlerEnv, handlerFns, literalWrites, ownWrites } from './intake-pagemap-flow-openers.mjs';

const LIFECYCLE = [ 'constructor', 'componentDidMount', 'componentDidUpdate' ];
const EMPTY = [ 'null', 'false', '0', '""' ];
const split = ( w ) => [ w.slice( 0, w.indexOf( '=' ) ), w.slice( w.indexOf( '=' ) + 1 ) ];

// In-page: the template elements of `component` with a whole-value binding (`onClick="{{ openMenu }}"`), outside the surface's root (`root`, a
// template id): [{ tpl, bindings: [value], shown }]; shown: a live copy is drawn (a box, not hidden by display or visibility).
export function controlsInPage( { component, root } ) {
	const template = document.createElement( 'template' );
	template.innerHTML = window.__dcAnnotatedTemplate ? window.__dcAnnotatedTemplate( component ) || '' : '';
	const drawn = new Set( [ ...document.querySelectorAll( '[data-dc-tpl]' ) ]
		.filter( ( e ) => component === e.parentElement?.closest( '.sc-host' )?.dataset.scName && e.getClientRects().length && 'visible' === getComputedStyle( e ).visibility )
		.map( ( e ) => e.dataset.dcTpl ) );
	return [ ...template.content.querySelectorAll( '[data-dc-tpl]' ) ].filter( ( e ) => ! ( root && e.closest( `[data-dc-tpl="${ root }"]` ) ) ).flatMap( ( e ) => {
		const bindings = [ ...e.attributes ].map( ( a ) => a.value.trim() ).filter( ( v ) => /^\{\{[^{}]+\}\}$/.test( v ) );
		return bindings.length ? [ { tpl: e.dataset.dcTpl, bindings, shown: drawn.has( e.dataset.dcTpl ) } ] : [];
	} );
}

// The same answer for widths Fill did not read (a sweep's flip widths), asked of the draft page at rest: { [width]: reason }, only for the
// widths `opener.widths` (Fill's own reads) does not name. url: the served draft at the surface's route; root: the surface's template id.
export async function notOfferedBeyondFill( browser, { url, opener, root, folder, widths } ) {
	const asked = Object.keys( opener?.widths || {} ).map( Number );
	const unasked = widths.filter( ( w ) => ! asked.includes( w ) );
	if ( ! opener?.state || ! unasked.length ) {
		return {};
	}
	const all = [ ...new Set( [ ...asked, ...widths ] ) ].sort( ( a, b ) => a - b );
	const page = await browser.newPage( { viewport: { width: all.at( -1 ), height: 900 } } );
	try {
		await serveInternet( page.context() );
		await loadDraftPage( page, () => page.goto( url ), { what: 'opener widths' } );
		await quietAfter( page, 5000, { quiet: 500 } );
		const controls = {};
		for ( const width of all ) {
			await page.setViewportSize( { width, height: 900 } );
			await quietAfter( page, 1500, { quiet: 150 } );
			controls[ width ] = await page.evaluate( controlsInPage, { component: opener.component, root } );
		}
		const no = widthsNotOffered( { folder, opener, controls, links: controlsMadeLinks( { folder, dc: opener.dc } ) } );
		return Object.fromEntries( Object.entries( no ).filter( ( [ w ] ) => unasked.includes( Number( w ) ) ) );
	} finally {
		await page.close();
	}
}

// The writes that open the surface, over every way of its opener: ['mega="lenses"'].
export function openingOf( opener ) {
	const all = [ ...new Set( ( opener?.ways || [] ).flatMap( ( w ) => {
		const held = new Set( ( w.bounds || [] ).map( ( b ) => b.key ) );
		const args = 'reach' === w.via ? w.calls.filter( ( c ) => ! c.store ).map( ( c ) => c.args ) : [ JSON.stringify( w.keys ) ];
		return args.flatMap( ( a ) => {
			try {
				return literalWrites( parseExpression( `(${ a })` ) );
			} catch {
				return [];
			}
		} ).filter( ( x ) => ! held.has( x.split( /[.=]/ )[ 0 ] ) );
	} ) ) ];
	const set = all.filter( ( w ) => ! EMPTY.includes( split( w )[ 1 ] ) );
	return set.length ? set : all;
}

// Whether writes read loosely could make one of the opening writes: the same value or an unread one, on its path or on one above it.
export function couldOpen( writes, opening ) {
	return [ ...writes ].map( split ).some( ( [ at, v ] ) => opening.map( split ).some( ( [ path, want ] ) => ( at === path && [ want, UNKNOWN ].includes( v ) ) || ( UNKNOWN === v && ( '*' === at || path.startsWith( `${ at }.` ) ) ) ) );
}

// The widths no visitor can open the surface at: { [width]: reason }. folder: the draft folder; opener: the surface's opener, its `dc` the
// component holding the state; controls: { [width]: controlsInPage's answer with the surface closed }; links: the `data-dc-tpl` numbers of the
// controls the page map makes ordinary links (lib/opener-made-links.mjs::controlsMadeLinks), which open nothing in the clone.
export function widthsNotOffered( { folder, opener, controls, links = new Set() } ) {
	const widths = Object.keys( controls || {} ).map( Number );
	const opening = openingOf( opener );
	const d = opener?.dc && opening.length && fs.existsSync( `${ folder }/${ opener.dc }.dc.html` ) ? loadDraft( folder, `${ opener.dc }.dc.html` ) : null;
	if ( ! d?.idx || ! widths.length ) {
		return {};
	}
	const opens = ( fn ) => couldOpen( ownWrites( fnWrites( d.idx, fn, handlerEnv( fn ), { loose: true } ), opener.dc ), opening );
	// Another component reaching this one's state (`dcLogic('<name>').setState`), by its name or by one the code does not give.
	const reached = fs.readdirSync( folder ).filter( ( f ) => f.endsWith( '.dc.html' ) && f !== d.file ).map( ( f ) => loadDraft( folder, f ) )
		.some( ( x ) => x.error || ( x.idx?.all || [] ).some( ( n ) => 'CallExpression' === n.type && [ opener.dc, '' ].includes( dcLogicName( n ) ) ) );
	const starts = LIFECYCLE.map( ( name ) => classMethod( d.idx, name ) ).filter( Boolean ).map( ( n ) => ( 'ClassProperty' === n.type ? n.value : n ) );
	if ( reached || starts.some( opens ) ) {
		return {};
	}
	const known = new Map();
	const opensBy = ( b ) => known.get( b ) ?? known.set( b, handlerFns( d.idx, b ).some( opens ) ).get( b );
	const shownAt = new Map();
	for ( const w of widths ) {
		for ( const c of controls[ w ].filter( ( x ) => ! links.has( x.tpl ) && x.bindings.some( opensBy ) ) ) {
			const at = shownAt.get( c.tpl ) ?? shownAt.set( c.tpl, [] ).get( c.tpl );
			c.shown && at.push( w );
		}
	}
	const places = [ ...shownAt.values() ];
	if ( ! places.length || places.some( ( at ) => ! at.length ) ) {
		return {};
	}
	const offered = widths.filter( ( w ) => places.some( ( at ) => at.includes( w ) ) );
	return Object.fromEntries( widths.filter( ( w ) => ! offered.includes( w ) ).map( ( w ) => [ w, `the draft shows no control that opens it at ${ w }px (shown at ${ offered.join( ', ' ) }px), so no visitor sees it there` ] ) );
}
