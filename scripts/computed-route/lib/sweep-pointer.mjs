// The hover, focus and pressed looks of every shown control on a page, paired with the draft's or not (tools/clone-ledger.mjs --visible, lib/sweep-visible.mjs):
// what each changes and how the change is timed, read by the completeness check's own reader (lib/leftovers-visible.mjs::stateTimings), so one movement
// written as `translate` or `transform` is one look. A control's looks are summed over what is inside its painted box, since the two sides draw them on different layers: the box
// a stretched transparent link covers, and a wrapper drawn exactly where the control is (lib/sweep-visible.mjs::collectInPage stamps it, data-sweep-at).
import { stateTimings, openDom, easeAsTimed } from './leftovers-visible.mjs';

// The width a pointer is assumed from: below it a hover is compared only where the draft states one (lib/sweep-visible.mjs::lookDiffs),
// and no panel is opened by pointing at it.
export const HOVER_FROM = 1024;
// The custom property that holds the site's normal ease (theme.json's transition.fast).
export const SITE_EASE_VAR = '--wp--custom--transition--fast';
const EXTRA = [ 'outline-style', 'outline-width', 'outline-color' ];
const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ) ) ? parseFloat( v ) : null );
const round = ( n ) => Math.round( n * 10 ) / 10;

// Where an element stands by its movement properties: [ x, y, scale x, scale y, turn in degrees ].
export function movement( { transform = 'none', translate = 'none', scale = 'none', rotate = 'none' } = {} ) {
	const m = /^matrix\(([^)]+)\)$/.exec( transform )?.[ 1 ].split( ',' ).map( Number ) ?? [ 1, 0, 0, 1, 0, 0 ];
	const t = 'none' === translate ? [ 0, 0 ] : String( translate ).split( ' ' ).map( parseFloat );
	const s = 'none' === scale ? [ 1, 1 ] : String( scale ).split( ' ' ).map( Number );
	return [ m[ 4 ] + ( t[ 0 ] || 0 ), m[ 5 ] + ( t[ 1 ] || 0 ), Math.hypot( m[ 0 ], m[ 1 ] ) * s[ 0 ], Math.hypot( m[ 2 ], m[ 3 ] ) * ( s[ 1 ] ?? s[ 0 ] ), Math.atan2( m[ 1 ], m[ 0 ] ) * 180 / Math.PI + ( 'none' === rotate ? 0 : parseFloat( rotate ) ) ].map( ( v ) => Math.round( v * 100 ) / 100 );
}

// One side's changes summed: { [mode]: { [look]: { to: [...], timed: [...] } } }. A length says how far it changed, a movement how far it moved.
export function lookOfTimings( timings ) {
	const out = {};
	// A line, outline or underline colour that only follows the words' colour (currentColor) is the colour's change, said once.
	const words = new Set( timings.filter( ( t ) => 'color' === t.name ).map( ( t ) => `${ t.mode } ${ t.to }` ) );
	for ( const t of timings ) {
		if ( /^(?:border-\w+-color|outline-color|text-decoration-color)$/.test( t.name ) && words.has( `${ t.mode } ${ t.to }` ) ) {
			continue;
		}
		const moved = t.movedTo && movement( t.movedTo ).map( ( v, i ) => ( t.inPaint && i < 2 ? 0 : round( v - movement( t.movedFrom )[ i ] ) ) );
		// A shift measured where it is painted (the `painted` entries) is not said again by the property that carries it.
		if ( t.inPaint && ! moved ) {
			continue;
		}
		const to = moved ? moved.join( ',' ) : null !== px( t.to ) && null !== px( t.from ) ? `${ round( px( t.to ) - px( t.from ) ) }px` : t.to;
		if ( moved && moved.every( ( v ) => ! v ) ) {
			continue;
		}
		const at = ( ( out[ t.mode ] ||= {} )[ t.property ] ||= { to: [], timed: [] } );
		! at.to.includes( to ) && at.to.push( to );
		const timed = t.duration ? `${ t.duration }s ${ t.delay }s ${ t.easing }` : t.untimed ? 'untimed' : 'at once';
		! at.timed.includes( timed ) && at.timed.push( timed );
	}
	return out;
}

// Reads the looks of the records collectInPage stamped (`c`, data-sweep-c) that are the surface's own controls, onto each as `looks`; `lookError` where
// a control could not be read. The page's pointer is moved off first.
// `known` (Set of lookKey) holds the controls an earlier state of the surface already read at this width: they are not read again (`seenBefore`).
export const lookKey = ( t ) => `${ t.tag }|${ t.label }|${ Math.round( t.box.w ) }x${ Math.round( t.box.h ) }`;
// `keepPointer`: the state is a panel the pointer holds open, so the pointer stays where it is.
// Returns the page's normal ease (easeAsTimed), null where it states none.
export async function pointerLooks( page, things, known = null, keepPointer = false, none = false ) {
	const modes = [ 'hover', 'focus', 'active' ];
	const ease = easeAsTimed( await page.evaluate( ( name ) => getComputedStyle( document.documentElement ).getPropertyValue( name ), SITE_EASE_VAR ) );
	const size = page.viewportSize();
	keepPointer || await page.mouse.move( size.width - 1, size.height - 1 );
	// One DevTools session and one copy of the document for every control of the page.
	let dom = null;
	for ( const t of things.filter( ( x ) => undefined !== x.c && ! x.outside ) ) {
		if ( none || known?.has( lookKey( t ) ) ) {
			t.seenBefore = true;
			continue;
		}
		try {
			dom ||= await openDom( page );
			t.looks = lookOfTimings( await stateTimings( page, `[data-sweep-c="${ t.c }"]`, { dom, modes, detail: true, extra: EXTRA, ...( t.covers ? { at: `[data-sweep-at~="${ t.c }"]` } : {} ) } ) );
		} catch ( e ) {
			t.lookError = String( e.message || e ).split( '\n' )[ 0 ].slice( 0, 160 );
			// A read that failed may have left a state forced on: a new session starts clean.
			await dom?.cdp.detach().catch( () => {} );
			dom = null;
		}
	}
	await dom?.cdp.detach();
	return ease;
}
