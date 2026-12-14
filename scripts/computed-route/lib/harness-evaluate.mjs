// Evaluating in-page functions that wait on the page's own timers or frames, on a page under lib/intake-harness.mjs's paused clock.
// It is a module of its own because lib/intake-defects-store.mjs::codeHash hashes lib/intake-harness.mjs: a change there makes the
// saved draft-defects result stale, and the next intake then forces every defect visit again (36 minutes on a 32-surface export).
import { harnessOptions, runClock } from './intake-harness.mjs';

// Real milliseconds a function gets to return before the clock is run beside it: a function that does not wait on the page's timers
// (nearly every evaluate) returns inside it and never moves virtual time.
const GRACE_MS = 150;
const harnessed = new WeakMap();

const underHarness = async ( page ) => {
	if ( ! harnessed.has( page ) ) {
		harnessed.set( page, await page.evaluate( () => !! window.__sgsHarness ).catch( () => false ) );
	}
	return harnessed.get( page );
};

// An in-page function that awaits a timer (`await new Promise( ( r ) => setTimeout( r, 250 ) )`) or a frame (`requestAnimationFrame`),
// evaluated on a page. Under the harness the page's clock is paused, so such a function never returns by itself: the skeleton read of
// a state-opened surface, which probes its controls (lib/skeleton-reveal.mjs::probeToggles, 250ms after each click) and then ends
// the page's transitions (parity/lib/devtools.mjs::endTransitions, two frames), sat idle for good, with no Node timer and an idle
// Chrome (intake.mjs eye-care-ward-end --surfaces lens-configurator, 14 December 2026). When the function has not returned within
// GRACE_MS the clock is run beside it, stepMs at a time (runClock), until it returns; a page with no harness (a draft served on its
// own) is just evaluated. `maxMs` of virtual time is the most it may take (a function that never returns throws, naming it).
export async function evaluateAsync( page, fn, arg, opts = {}, maxMs = 300000 ) {
	const o = harnessOptions( opts );
	if ( o.disable.includes( 'clock' ) || ! await underHarness( page ) ) {
		return page.evaluate( fn, arg );
	}
	let finished = false;
	const run = page.evaluate( fn, arg ).finally( () => {
		finished = true;
	} );
	run.catch( () => {} );
	await Promise.race( [ run.catch( () => {} ), new Promise( ( r ) => setTimeout( r, GRACE_MS ).unref() ) ] );
	for ( let spent = 0; ! finished; spent += o.stepMs ) {
		if ( spent >= maxMs ) {
			throw new Error( `harness: ${ fn.name || 'the in-page function' } did not return within ${ maxMs }ms of virtual time` );
		}
		try {
			await runClock( page, o.stepMs, opts );
		} catch ( e ) {
			if ( ! finished ) {
				throw e;
			}
		}
	}
	return run;
}

// `page` with its evaluate going through evaluateAsync, for a read that settles the page with helpers that await timers or frames
// (parity/lib/devtools.mjs::settleAnimations); every other member is the page's own.
export function clockDriven( page, opts = {} ) {
	return new Proxy( page, { get: ( t, k ) => ( 'evaluate' === k ? ( fn, arg ) => evaluateAsync( t, fn, arg, opts ) : 'function' === typeof t[ k ] ? t[ k ].bind( t ) : t[ k ] ) } );
}
