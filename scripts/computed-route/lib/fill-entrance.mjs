// Entrances for Fill (Spec 48 FR-48-47, the render check of the motion writer in lib/fill-motion.mjs): what a draft
// element does as it paints in, measured in a real browser. The sampling is the walker's one sampler
// (scripts/parity/lib/entrances.mjs::sampleEntrances, in its probe mode: every frame's pose of each job's element, the pose at the
// first sampled frame, the scroll sweep, loops); this module opens the browser and the draft's state for it, and shapes what it
// returns into the entrance the motion writer writes (shapeEntrance).
import { loadDraft } from './draft-boot.mjs';
import { sampleEntrances as sampleOnePage, SWEEP } from '../../parity/lib/entrances.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { makeHelpers } from '../../parity/lib/helpers.mjs';
import { waitForMotion } from '../../parity/lib/devtools.mjs';
import { loadChromium, routeDraft } from './fill-read.mjs';
import { openState } from './fill-open.mjs';
import { tolerance } from './motion-check.mjs';

// Sets the surface's state for the probe (lib/fill-open.mjs::openState), letting the motion the state starts play: the probe
// is sampling it, and an ended transition would read as a jump to the end pose.
export const openPlaying = ( page, opener, width ) => openState( page, opener, width, { settle: ( p ) => waitForMotion( p, { floor: 400, cap: 3000 } ) } );

export { SWEEP };

// Probes the entrances of every job (the skeleton's targets) on the draft at one width. The probe starts before the
// page's own scripts and the draft's open step, so a load animation and a single-page draft's view both play inside the
// window, and it sweeps down the page so a scroll entrance plays too (`sweep: null` keeps the page still). A surface that
// exists only while a draft state holds (a drawer, a mega-menu panel) passes its `opener` (lib/fill-open.mjs::stateOpener),
// and the page's state is set through `openWith` once the page has loaded, as the read does, so the entrances sampled are
// those of the open surface. A state that did not open (the opener's verdict says `ok: false`) samples nothing, never the
// closed page's motion; the verdict goes to `onOpen` so the caller can raise a row. With `held` the page's clock is held and
// stepped one frame at a time (stepClock), so a busy machine cannot make the frames late. Returns { id: raw probe result }.
export async function sampleEntrances( { url, jobs, open = null, opener = null, openWith = openPlaying, onOpen = null, width = 1440, windowMs = 4500, sweep = SWEEP, headless = true, external = false, mirror = {}, held = false } ) {
	const { chromium } = await loadChromium();
	const origin = new URL( url ).origin;
	const browser = await chromium.launch( { headless, args: [ '--hide-scrollbars' ] } );
	try {
		const ctx = await browser.newContext( { viewport: { width, height: 900 } } );
		await routeDraft( ctx, { origin, external, mirror } );
		const page = await ctx.newPage();
		const h = makeHelpers( page, 'draft', { cb: ( u ) => u, RESOLVE: resolveFinder.toString(), onAction: null } );
		// Before the probe is installed, so its frames and its clock are the held ones.
		if ( held ) {
			await page.clock.pauseAt( Date.now() + 1000 );
		}
		let verdict = null;
		// The one sampler installs its probe before the page's own scripts run, so an entrance that plays at load is seen from its
		// first frame; the page, the draft's open step and the surface's state come up inside it.
		const load = async () => {
			await loadDraft( page, () => h.goto( url ), { what: `motion sample ${ width }px` } );
			if ( open ) {
				await h.clickText( open, { wait: 50 } );
			}
			verdict = opener?.state ? await openWith( page, opener, width ) : null;
			verdict && onOpen?.( verdict );
		};
		const sample = () => sampleOnePage( page, 'draft', {}, { probe: { jobs, windowMs, sweep, load, stepped: held } } );
		const raw = held ? await stepClock( page, sample ) : await sample();
		return false === verdict?.ok ? {} : raw;
	} finally {
		await browser.close();
	}
}

// Runs `work` while the page's held clock is advanced one frame at a time, each followed by a real frame's wait so the
// browser renders and its observers see the step. Every frame the probe reads is then FRAME_MS after the one before,
// however busy the machine is.
async function stepClock( page, work ) {
	let going = true;
	const pump = ( async () => {
		while ( going ) {
			await page.clock.runFor( FRAME_MS ).catch( () => {} );
			await new Promise( ( r ) => setTimeout( r, FRAME_MS ) );
		}
	} )();
	try {
		return await work();
	} finally {
		going = false;
		await pump;
	}
}

// The motion writer's render check: every job sampled at 375, 768 and 1440 and shaped. Returns { '<job id>': { 375,
// 768, 1440: shapeEntrance() result, or null when the element was found and played no entrance } }; a width where the
// element was not found has no key.
export const SAMPLE_WIDTHS = [ 375, 768, 1440 ];
export async function sampleWidths( { jobs, ...opts } ) {
	return ( await sampleMotion( { jobs, ...opts } ) ).entrances;
}

// Entrances and loops from the same page loads: { entrances (as sampleWidths), loops: { '<job id>': { 375, 768, 1440:
// { loops, box, marquee, smil, words } } } }, a job and width present in `loops` only when the element runs an endless
// animation, is a <marquee> or holds SVG animation elements there. `opened` is the opener's verdict at each width where
// the state was set ({ [width]: { ok, reason, ... } }); a width whose verdict is not ok sampled nothing. An entrance only
// the frames can time, read between frames too far apart (tooCoarse), is sampled again on a page opened afresh with its
// clock held, and the finer reading kept; `unsettled` names each one that reading did not find.
export async function sampleMotion( { jobs, ...opts } ) {
	const unsettled = [];
	const entrances = Object.fromEntries( jobs.map( ( j ) => [ j.id, {} ] ) );
	const loops = {};
	const found = {};
	const opened = {};
	for ( const width of SAMPLE_WIDTHS ) {
		const raw = await sampleEntrances( { ...opts, jobs, width, onOpen: ( v ) => ( opened[ width ] = v ) } );
		for ( const j of jobs ) {
			const r = raw[ j.id ];
			if ( ! r ) {
				continue;
			}
			entrances[ j.id ][ width ] = shapeEntrance( r );
			found[ j.id ] = { ...( found[ j.id ] || {} ), [ width ]: r };
		}
		const again = jobs.filter( ( j ) => tooCoarse( entrances[ j.id ][ width ] ) );
		const second = again.length ? await sampleEntrances( { ...opts, jobs: again, width, held: true } ) : {};
		for ( const { id } of again ) {
			const next = shapeEntrance( second[ id ] );
			if ( next && next.frameGapMs < entrances[ id ][ width ].frameGapMs ) {
				entrances[ id ][ width ] = next;
			}
			if ( tooCoarse( entrances[ id ][ width ] ) ) {
				unsettled.push( `${ id } at ${ width }px: only the frames time its entrance and they came ${ entrances[ id ][ width ].frameGapMs }ms apart on two readings, so the time is not exact` );
			}
		}
	}
	unsettled.forEach( ( line ) => console.log( `motion sample: ${ line }` ) );
	// A job that runs motion at some width carries an entry at every width the element was found, so a width where the
	// render shows none is visible (`loops: []`).
	for ( const [ id, byWidth ] of Object.entries( found ) ) {
		if ( Object.values( byWidth ).some( ( r ) => r.loops?.length || r.marquee || r.smil?.length ) ) {
			loops[ id ] = Object.fromEntries( Object.entries( byWidth ).map( ( [ width, r ] ) => [ width, { loops: r.loops || [], box: r.box, marquee: r.marquee, smil: r.smil || [], words: r.words || [] } ] ) );
		}
	}
	return { entrances, loops, opened, unsettled };
}

// An entrance whose running time only the frames give (the browser states none), read between frames further apart than
// one written step, so it cannot tell two timings a step apart.
export const tooCoarse = ( e ) => !! e && null === e.playDuration && e.frameGapMs > STEP_MS;

// Sampling every frame resolves a time to about +-17ms at 60Hz, so a duration or delay is rounded to the 50ms an
// author would set, and a delay of two frames or less is the 0 it measures as.
export const STEP_MS = 50;
export const JITTER_MS = 40;
export const FRAME_MS = 16;
const toStep = ( ms ) => Math.round( ms / STEP_MS ) * STEP_MS;

// The translation a pose applies, in px: from its transform matrix and its translate property.
export function translationOf( pose ) {
	let x = 0;
	let y = 0;
	const m = /^matrix\(([^)]+)\)$/.exec( pose.transform || '' );
	const m3 = /^matrix3d\(([^)]+)\)$/.exec( pose.transform || '' );
	if ( m ) {
		const v = m[ 1 ].split( ',' ).map( Number );
		[ x, y ] = [ v[ 4 ], v[ 5 ] ];
	} else if ( m3 ) {
		const v = m3[ 1 ].split( ',' ).map( Number );
		[ x, y ] = [ v[ 12 ], v[ 13 ] ];
	}
	const t = /^(-?[\d.]+)px(?: (-?[\d.]+)px)?$/.exec( pose.translate || '' );
	if ( t ) {
		x += Number( t[ 1 ] );
		y += Number( t[ 2 ] ?? 0 );
	}
	return { x: Math.round( x * 100 ) / 100, y: Math.round( y * 100 ) / 100 };
}

const atRest = ( p ) => p.opacity >= 0.95 && 0 === translationOf( p ).x && 0 === translationOf( p ).y && 1 === scaleOf( p ) && 0 === rotateOf( p ) && [ p.filter, p.clipPath ].every( ( v ) => ! v || 'none' === v );

// One probe result as an entrance, or null when the element did not move (static) or is still moving at the end (a loop,
// not an entrance). An element that was off-screen when first seen and started moving once it met the viewport is a
// `scroll` entrance timed from that moment; any other is a `load` entrance timed from first sight. This is the one place
// that decides an entrance's time: the number the browser states on the element's own Animation object (`playDuration`,
// `playDelay`), else what the frames give, which run late on a busy machine. A stated delay counts where the frames would
// time the same start (a held jump, or a load entrance): a scroll entrance's script may start it later. delayMs and
// durationMs are rounded to STEP_MS, and a delay of two frames or less (JITTER_MS) is the 0 it measures as; the raw times
// are kept for a caller that knows the step the code uses. The distance is read from the pose at the first sampled
// frame; when that frame is already at rest (an entrance with no backwards fill, or a scroll entrance first seen at rest)
// the first frame that moved is used. An element that jumps from rest to its from-pose and holds there (a backwards fill
// through a delay) starts moving a frame before its second change, and the jump is its trigger, so the hold is its
// delay. `exactDelay` is false for a scroll entrance with no hold. `playDelay` is the delay the draft's code gave the animation
// itself and `playDuration` how long it runs it for (null when the probe read none). Returns { trigger, delayMs, durationMs, delayRawMs, playDelay, playDuration, frameGapMs, durationRawMs, distancePx, x,
// y, scale, opacityFrom, from: { opacity, transform, translate, filter, clipPath }, fromFirstChange, samples }; `samples`
// is the probe's [{ f, pose }] at 0, half and all of each finite animation's run (null from an older probe).
export function shapeEntrance( raw ) {
	if ( ! raw || null === raw.start || raw.loop ) {
		return null;
	}
	const offscreen = null !== ( raw.visibleAt ?? null ) && raw.visibleAt - raw.seenAt > 150;
	const trigger = offscreen && raw.start >= raw.visibleAt - JITTER_MS ? 'scroll' : 'load';
	const base = 'scroll' === trigger ? raw.visibleAt : raw.seenAt;
	const useChange = atRest( raw.first ) && raw.firstChange;
	const from = useChange ? raw.firstChange : raw.first;
	const { x, y } = translationOf( from );
	const held = useChange && null !== ( raw.secondAt ?? null ) && raw.secondAt - raw.start > JITTER_MS;
	const moveStart = held ? raw.secondAt - FRAME_MS : raw.start;
	// A held jump is the trigger moment itself, so its hold is the exact delay; otherwise the delay runs from first sight
	// or, for a scroll entrance, from the first frame the element met the viewport (the draft's own start line is later,
	// so that delay is an upper bound: `exactDelay` false).
	const delayRaw = Math.max( 0, moveStart - ( held ? raw.start : base ) );
	const delay = ( held || 'load' === trigger ? raw.playDelay : null ) ?? delayRaw;
	const duration = raw.playDuration ?? raw.end - moveStart;
	return {
		trigger,
		delayMs: delay <= JITTER_MS ? 0 : toStep( delay ),
		durationMs: Math.max( 0, toStep( duration ) ),
		delayRawMs: Math.round( delay ),
		playDelay: raw.playDelay ?? null,
		playDuration: raw.playDuration ?? null,
		frameGapMs: raw.frameGapMs ?? null,
		durationRawMs: Math.round( duration ),
		distancePx: Math.round( Math.hypot( x, y ) * 100 ) / 100,
		x,
		y,
		scale: scaleOf( from ),
		rotate: rotateOf( from ),
		easing: raw.easing ?? null,
		opacityFrom: from.opacity,
		from: { opacity: String( from.opacity ), transform: from.transform, translate: from.translate, filter: from.filter ?? 'none', clipPath: from.clipPath ?? 'none' },
		fromFirstChange: !! useChange,
		samples: raw.samples ?? null,
		held,
		exactDelay: held || 'load' === trigger,
	};
}

// The rotation a pose applies, in degrees: the transform matrix's angle plus the rotate property's, 0 when none.
export function rotateOf( pose ) {
	let deg = 0;
	const m = /^matrix\(([^)]+)\)$/.exec( pose.transform || '' );
	if ( m ) {
		const [ a, b ] = m[ 1 ].split( ',' ).map( Number );
		deg += ( Math.atan2( b, a ) * 180 ) / Math.PI;
	}
	const p = /(-?[\d.]+)deg/.exec( pose.rotate || '' );
	if ( p ) {
		deg += Number( p[ 1 ] );
	}
	return Math.round( deg * 100 ) / 100;
}

// The uniform scale a pose applies (the transform matrix's x scale times the scale property), 1 when none.
export function scaleOf( pose ) {
	let s = 1;
	const m = /^matrix\(([^)]+)\)$/.exec( pose.transform || '' );
	if ( m ) {
		const [ a, b ] = m[ 1 ].split( ',' ).map( Number );
		s = Math.hypot( a, b );
	}
	const p = /^(-?[\d.]+)/.exec( pose.scale || '' );
	if ( p ) {
		s *= Number( p[ 1 ] );
	}
	return Math.round( s * 1000 ) / 1000;
}
