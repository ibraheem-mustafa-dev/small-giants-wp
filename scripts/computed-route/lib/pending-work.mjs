// What a draft page has still to do after an action: its own timers and intervals, its fetches, its animation frames and its finite
// keyframe or script animations. A reader that fired an event or a click waits for that work instead of a fixed time, and
// never longer than the fixed time it replaces. CSS transitions are not counted: every reader ends them itself
// (parity/lib/devtools.mjs::settleAnimations). A page under lib/intake-harness.mjs's paused clock is never watched: its
// waits are virtual time, which the reader drives.
import { settleAnimations } from '../../parity/lib/devtools.mjs';

// In-page (self-contained): wraps the page's timer and frame functions once, and sets window.__sgsWork( ms ), which
// resolves after two frames (a render the action scheduled has run by then) whether anything may still change the page
// within `ms` of the call (or, given `deadline`, a time on the page's own clock: a timer due by then, or other work while
// it has not passed), and window.__sgsRest( ms ), which resolves once nothing can, and after `ms` at the latest.
export function watchWork() {
	if ( window.__sgsWork || window.__sgsHarness ) {
		return;
	}
	const timers = new Map();
	const frames = new Set();
	const later = window.setTimeout.bind( window );
	const every = window.setInterval.bind( window );
	const stop = window.clearTimeout.bind( window );
	const stopEvery = window.clearInterval.bind( window );
	const frame = window.requestAnimationFrame.bind( window );
	const unframe = window.cancelAnimationFrame.bind( window );
	const delay = ( ms ) => Math.max( 0, Number( ms ) || 0 );
	// A framework renders through message-port tasks (React: in slices, each posting the next), which no timer or frame shows:
	// a message posted within QUIET ms says a render may still be under way.
	const QUIET = 50;
	let posted = -QUIET;
	const post = window.MessagePort?.prototype.postMessage;
	post && ( window.MessagePort.prototype.postMessage = function ( ...args ) {
		posted = performance.now();
		return post.apply( this, args );
	} );
	window.setTimeout = ( fn, ms, ...args ) => {
		if ( 'function' !== typeof fn ) {
			return later( fn, ms, ...args );
		}
		const id = later( () => {
			timers.delete( id );
			fn.apply( window, args );
		}, ms );
		timers.set( id, performance.now() + delay( ms ) );
		return id;
	};
	window.setInterval = ( fn, ms, ...args ) => {
		if ( 'function' !== typeof fn ) {
			return every( fn, ms, ...args );
		}
		const id = every( () => {
			timers.set( id, performance.now() + delay( ms ) );
			fn.apply( window, args );
		}, ms );
		timers.set( id, performance.now() + delay( ms ) );
		return id;
	};
	window.clearTimeout = ( id ) => {
		timers.delete( id );
		stop( id );
	};
	window.clearInterval = ( id ) => {
		timers.delete( id );
		stopEvery( id );
	};
	window.requestAnimationFrame = ( fn ) => {
		const id = frame( ( t ) => {
			frames.delete( id );
			fn( t );
		} );
		frames.add( id );
		return id;
	};
	window.cancelAnimationFrame = ( id ) => {
		frames.delete( id );
		unframe( id );
	};
	// A draft fetches a child component the first time a panel shows it. The answer is still to be read and rendered when the
	// fetch resolves, so its end counts as a message just posted.
	let fetching = 0;
	const get = window.fetch?.bind( window );
	const fetched = () => {
		fetching--;
		posted = performance.now();
	};
	get && ( window.fetch = ( ...args ) => {
		fetching++;
		const answer = get( ...args );
		answer.then( fetched, fetched );
		return answer;
	} );
	const playing = ( a ) => ( 'running' === a.playState || a.pending ) && ! ( window.CSSTransition && a instanceof window.CSSTransition ) && a.timeline === document.timeline && Number.isFinite( a.effect?.getComputedTiming?.().endTime );
	window.__sgsWork = ( ms, deadline = null ) => new Promise( ( done ) => {
		const until = deadline ?? performance.now() + ms;
		const open = () => null === deadline || performance.now() < deadline;
		const turn = ( next ) => frame( () => later( next, 0 ) );
		const loading = () => 'loading' === document.fonts?.status || [ ...document.images ].some( ( i ) => ! i.complete && 'lazy' !== i.loading );
		turn( () => turn( () => done( performance.now() - posted < QUIET || [ ...timers.values() ].some( ( due ) => due <= until ) || ( open() && ( fetching > 0 || frames.size > 0 || document.getAnimations().some( playing ) || loading() ) ) ) ) );
	} );
	window.__sgsRest = async ( ms ) => {
		const end = performance.now() + ms;
		while ( performance.now() < end && await window.__sgsWork( end - performance.now() ) && performance.now() < end ) {
			await new Promise( ( done ) => later( done, 20 ) );
		}
	};
}

// Whether the page may still change within `ms`, or by `deadline` on its own clock. A page with no watch (one loaded
// again since watchWork) says it may.
export const workDue = ( page, ms, deadline = null ) => page.evaluate( ( [ left, by ] ) => ( window.__sgsWork ? window.__sgsWork( left, by ) : true ), [ Math.max( 0, ms ), deadline ] ).catch( () => true );

// Settles the page after an action: waits until nothing can change it, `floor` ms at the longest, then ends its
// transitions and waits out its finite animations (up to `cap` ms). A page with no watch waits the whole floor.
export async function settleWork( page, floor, cap = 3000 ) {
	const rested = await page.evaluate( ( ms ) => ( window.__sgsRest ? window.__sgsRest( ms ).then( () => true ) : false ), floor ).catch( () => false );
	await settleAnimations( page, { floor: rested ? 0 : floor, cap } );
}
