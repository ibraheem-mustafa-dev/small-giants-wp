// The motion part whose hover timing reaches an element the part's own selector is not: a nav item's link and label are
// painted by the item's hover settings, and a timing set on the `item` part reaches them
// (includes/motion/class-sgs-motion-base-transitions.php::painters, table data/part-painters.json). Where the draft times
// such an element's movement apart from its paint, the part's hover state holds both, which one block setting cannot.
import fs from 'node:fs';
import { paintHoverTimings, restTimingOf, sameRun, isPaint, pointerLooks, entryFor, atSite, siteTiming, SITE } from './fill-timing.mjs';
import { paintLayer } from './fill-motion-element.mjs';
import { snapToken } from './motion-tokens.mjs';
import { timeToMs } from './resolve.mjs';
import { READ_WIDTHS } from './fill-read.mjs';
import { menuBoxSlot } from './menu-item-box.mjs';

const TABLE = new URL( '../../../plugins/sgs-blocks/includes/motion/data/part-painters.json', import.meta.url );
let table = null;

// The last compound's classes of a selector, pseudo elements left off.
const classesOf = ( selector ) => [ ...( String( selector ).replace( /^&.*/, '' ).trim().split( /\s*[>+~]\s*|\s+/ ).pop() || '' ).replace( /::?[\w-]+$/, '' ).matchAll( /\.([\w-]+)/g ) ].map( ( m ) => m[ 1 ] );

// The part (never `root`) that times the element at `slot`, or null. targets: the block's motion targets. A menu link's paint
// sits on its item's box, so the box's painters time the link too. Where the parts' painters name one class they all
// share (a form's Previous and Next buttons are one class at two positions), the part whose settings calibration measured
// at exactly this slot answers: home( part ) is that slot (lib/fill-part-pairing.mjs::exactHome).
export function painterPart( block, slot, targets, painters = ( table ??= JSON.parse( fs.readFileSync( TABLE, 'utf8' ) ) ), home = null ) {
	if ( ! slot ) {
		return null;
	}
	const own = new Set( [ ...classesOf( slot ), ...classesOf( menuBoxSlot( slot ) ) ] );
	const hits = targets.filter( ( t ) => 'part' === t.kind && ( painters[ block ]?.[ t.target ] ?? [] ).some( ( row ) => classesOf( row.selector ).some( ( c ) => own.has( c ) ) ) );
	const homed = home && hits.length > 1 ? hits.find( ( t ) => home( t.target ) === slot ) : null;
	return ( homed ?? hits[ 0 ] )?.target ?? null;
}

// The element's movement timing at its widest drawn width: the resting list's entry for the first property its hover or
// press look changes that is not paint, or null.
function movementTiming( reads, id ) {
	for ( const w of [ ...READ_WIDTHS ].sort( ( a, b ) => b - a ) ) {
		const moved = pointerLooks( reads, id, w ).flatMap( ( l ) => Object.keys( l.declared || {} ) ).find( ( p ) => ! isPaint( p ) && ! p.startsWith( 'transition' ) && ! p.startsWith( '--' ) );
		const entries = restTimingOf( reads, id, w );
		if ( moved ) {
			const e = entryFor( entries, moved );
			return { duration: e[ 'transition-duration' ], easing: e[ 'transition-timing-function' ] };
		}
	}
	return null;
}

// The hover state values the part needs where the draft times the element's movement apart from its paint:
// { duration, easing, paintDuration, paintEasing }; where one timing serves both, the paint fields alone when `bare` (the
// element's default look, lib/fill-timing.mjs::defaultTiming) would run its paint otherwise; else null. ctx:
// lib/motion-tokens.mjs.
export function splitTimingLayer( { reads, id, ctx, bare = null } ) {
	const paint = reads ? paintHoverTimings( reads, id ) : {};
	const widest = Object.keys( paint ).map( Number ).sort( ( a, b ) => b - a )[ 0 ];
	const move = widest ? movementTiming( reads, id ) : null;
	const context = widest && ( 'function' === typeof ctx ? ctx() : ctx );
	if ( ! context ) {
		return null;
	}
	const paintOnly = () => ( bare ? paintLayer( paint, context, bare ).values : null );
	if ( ! move ) {
		return paintOnly();
	}
	const site = siteTiming( context.tokens );
	const at = atSite( paint, site )[ widest ];
	const real = SITE === move.duration ? { duration: site.duration, easing: site.easing } : move;
	// Both untimed are both the site's ease, which the element's own look holds.
	if ( sameRun( real, { duration: at[ 'transition-duration' ].value, easing: at[ 'transition-timing-function' ].value } ) ) {
		return paintOnly();
	}
	// The part has no timing of its own for the element yet, so both halves of the paint timing are written.
	const painted = paintLayer( paint, context, () => ( { duration: null, easing: null } ) );
	const snap = ( v, type ) => snapToken( v, type, { ...context, prefer: [ type ] } );
	return { ...painted.values, duration: SITE === move.duration ? site.durationRef : snap( timeToMs( move.duration ), 'duration' ), easing: SITE === move.duration ? site.easingRef : snap( move.easing, 'easing' ) };
}

// The paint timing of one located draft element (the part-look reader has no skeleton target for it), through the same
// rule as a target's (lib/fill-timing.mjs::paintHoverTimings): declared: its resting rule, rendered: its computed resting
// values, looks: its state looks at this width. Null where no hover or press look changes paint.
export function instancePaint( { declared, rendered, looks } ) {
	const at = ( v ) => ( { 1440: { x: v } } );
	return paintHoverTimings( { declared: at( declared || {} ), widths: at( { styles: rendered } ), states: { 1440: { looks: { x: looks || [] } } } }, 'x' )[ 1440 ] ?? null;
}

// Per part, the paint timing its located copies agree on at each width ({ part: { width: timing } }); a width whose copies
// differ, or a part with none, is left out. reads: the part-look reader's { part: { width: [ instance ] } }.
export function paintByPart( reads ) {
	const out = {};
	for ( const [ part, byWidth ] of Object.entries( reads ) ) {
		for ( const [ w, list ] of Object.entries( byWidth ) ) {
			const timed = list.map( ( i ) => i.paint ).filter( Boolean );
			if ( timed.length && 1 === new Set( timed.map( ( t ) => JSON.stringify( t ) ) ).size ) {
				( out[ part ] ??= {} )[ w ] = timed[ 0 ];
			}
		}
	}
	return out;
}
