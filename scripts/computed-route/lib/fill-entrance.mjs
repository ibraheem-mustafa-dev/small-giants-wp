// Entrances for Fill (Spec 48 FR-48-47, the render check of the motion writer in lib/fill-motion.mjs): what a draft
// element does as it paints in, measured in a real browser. The walker's sampler (scripts/parity/lib/entrances.mjs::sampleEntrances)
// keeps only when each block's pose first and last changed, keyed by its words; Fill also needs the pose at the first
// sampled frame (the distance an element travels), must start before a single-page draft's open click, and must see the
// entrances that play as an element scrolls into view, so it runs its own probe with the same idea: poll every frame,
// compare the pose, scroll down the page a step at a time, treat a block still moving at the end as a loop.
import { resolveFinder } from '../../parity/lib/collect.mjs';
import { makeHelpers } from '../../parity/lib/helpers.mjs';
import { waitForMotion } from '../../parity/lib/devtools.mjs';
import { loadChromium, routeDraft } from './fill-read.mjs';
import { openState } from './fill-open.mjs';

const RESOLVE = resolveFinder.toString();

// In-page. Starts polling every frame for every job (jobs: [{ id, finder }]) and stores a promise on window.__fillProbe
// that resolves with { id: { seenAt, visibleAt, first, firstChange, start, secondAt, end, loop, samples } } for each element found. With a
// sweep, from sweep.afterMs on the page scrolls down by sweep.step of the viewport height every sweep.everyMs until it
// reaches the bottom; the probe ends windowMs after it starts and sweep.settleMs after the last scroll, whichever is
// later. `visibleAt` is the first frame the element's box meets the viewport. A pose is the element's own opacity,
// transform, translate, scale, rotate, filter and clip-path: the block that animates is the element whose own pose
// changes, so a child moved only by its parent's animation is not an entrance of its own.
function startProbe( [ jobs, resolveSrc, windowMs, sweep ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const seen = new Map();
	const poseOf = ( el ) => {
		const own = getComputedStyle( el );
		const opacity = Math.round( parseFloat( own.opacity ) * 1000 ) / 1000;
		return { opacity, transform: own.transform, translate: own.translate, scale: own.scale, rotate: own.rotate, filter: own.filter, clipPath: own.clipPath, key: `${ Math.round( opacity * 20 ) / 20 }|${ own.transform }${ own.translate }${ own.scale }${ own.rotate }${ own.filter }${ own.clipPath }` };
	};
	// The timing easing of the first animation that moves the element (Web Animations, CSS animations and transitions all
	// appear in getAnimations). A CSS animation's curve sits on its keyframes, not on its effect timing. null when none.
	const easingOf = ( el ) => {
		const a = ( el.getAnimations ? el.getAnimations() : [] ).find( ( x ) => x.effect?.getTiming );
		if ( ! a ) {
			return null;
		}
		const timing = a.effect.getTiming().easing;
		const keyframe = 'string' === typeof a.animationName ? a.effect.getKeyframes()[ 0 ]?.easing : null;
		return keyframe || timing || null;
	};
	const inView = ( el ) => {
		const r = el.getBoundingClientRect();
		return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
	};
	const t0 = performance.now();
	let lastScroll = t0;
	let scrolledToEnd = ! sweep;
	window.__fillProbe = new Promise( ( done ) => {
		const tick = () => {
			const now = performance.now();
			for ( const j of jobs ) {
				let s = seen.get( j.id );
				if ( s && ! s.el.isConnected ) {
					seen.delete( j.id );
					s = null;
				}
				if ( ! s ) {
					const el = resolve( j.finder );
					if ( el ) {
						const p = poseOf( el );
						seen.set( j.id, { el, seenAt: now, visibleAt: inView( el ) ? now : null, first: p, lastKey: p.key, firstChange: null, easing: null, start: null, secondAt: null, end: null, anims: new Set() } );
					}
					continue;
				}
				for ( const a of s.el.getAnimations ? s.el.getAnimations() : [] ) {
					if ( Number.isFinite( a.effect?.getComputedTiming?.().activeDuration ) ) {
						s.anims.add( a );
					}
				}
				if ( null === s.visibleAt && inView( s.el ) ) {
					s.visibleAt = now;
				}
				const p = poseOf( s.el );
				if ( p.key !== s.lastKey ) {
					if ( null !== s.start && null === s.secondAt ) {
						s.secondAt = now;
					}
					s.start ??= now;
					if ( ! s.firstChange ) {
						s.firstChange = p;
						s.easing = easingOf( s.el );
					}
					s.end = now;
					s.lastKey = p.key;
				}
			}
			if ( ! scrolledToEnd && now - t0 >= sweep.afterMs && now - lastScroll >= sweep.everyMs ) {
				const before = scrollY;
				scrollBy( 0, Math.round( innerHeight * sweep.step ) );
				lastScroll = now;
				scrolledToEnd = scrollY === before || scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
			}
			if ( now - t0 < windowMs || ! scrolledToEnd || ( sweep && now - lastScroll < sweep.settleMs ) ) {
				requestAnimationFrame( tick );
				return;
			}
			// The element's endless animations as the draft's code made them (timing and keyframes, read from the
			// Animation objects), its box, a <marquee>'s attributes and the SVG animation elements inside it.
			const KF = [ 'transform', 'translate', 'scale', 'rotate', 'opacity', 'filter', 'boxShadow' ];
			const endless = ( el ) => ( el.getAnimations ? el.getAnimations() : [] ).filter( ( a ) => Infinity === a.effect?.getComputedTiming?.().iterations ).map( ( a ) => {
				const t = a.effect.getTiming();
				const frames = a.effect.getKeyframes().map( ( k ) => Object.fromEntries( [ [ 'offset', k.computedOffset ], ...KF.filter( ( p ) => undefined !== k[ p ] ).map( ( p ) => [ p, String( k[ p ] ) ] ) ] ) );
				return { css: 'string' === typeof a.animationName, name: a.animationName ?? null, duration: 'number' === typeof t.duration ? t.duration : null, delay: t.delay || 0, direction: t.direction, easing: t.easing, playbackRate: a.playbackRate, frames };
			} );
			// A stamped element with no endless animation of its own also owns those of the elements the draft's code builds
			// inside it (no stamped element between them: no other target can name them), each with the moving element's own
			// box, which a percentage travel is measured against (a marquee track the code builds inside its strip). An unstamped
			// element owns none: the filter keeps only elements whose nearest stamped ancestor is `el`.
			const loopsOf = ( el ) => {
				const own = endless( el );
				if ( own.length ) {
					return own;
				}
				return [ ...el.querySelectorAll( '*' ) ].filter( ( x ) => ! x.hasAttribute( 'data-dc-tpl' ) && x.parentElement.closest( '[data-dc-tpl]' ) === el ).flatMap( ( x ) => endless( x ).map( ( l ) => ( { ...l, box: { width: x.offsetWidth, height: x.offsetHeight } } ) ) );
			};
			const ATTRS = [ 'attributeName', 'type', 'values', 'from', 'to', 'by', 'dur', 'repeatCount', 'keyTimes', 'calcMode', 'begin', 'end', 'fill' ];
			const mediaOf = ( el ) => ( {
				box: { width: el.offsetWidth, height: el.offsetHeight, surface: 'IMG' === el.tagName || 'none' !== getComputedStyle( el ).backgroundImage },
				marquee: 'MARQUEE' === el.tagName ? Object.fromEntries( [ 'direction', 'scrollamount', 'scrolldelay', 'truespeed', 'behavior' ].map( ( k ) => [ k, el.getAttribute( k ) ] ) ) : null,
				smil: [ ...el.querySelectorAll( 'animate, animateTransform, set' ) ].map( ( a ) => Object.fromEntries( [ [ 'tag', a.localName ], ...ATTRS.map( ( k ) => [ k, a.getAttribute( k ) ] ), [ 'base', a.parentElement?.getAttribute( a.getAttribute( 'attributeName' ) || '' ) ?? null ] ] ) ),
			} );
			const strip = ( p ) => p && { opacity: p.opacity, transform: p.transform, translate: p.translate, scale: p.scale, rotate: p.rotate, filter: p.filter, clipPath: p.clipPath };
			// Sample mode (FR-48-28, FR-48-47): every finite animation the element ran, paused and sought to 0, half and
			// all of its own duration (a hair before the end, which is past the active phase), with the pose read at each.
			const samplesOf = ( s ) => {
				const list = [ ...s.anims ].filter( ( a ) => a.effect.getComputedTiming().duration > 0 );
				return list.length ? [ 0, 0.5, 1 ].map( ( f ) => {
					for ( const a of list ) {
						const t = a.effect.getComputedTiming();
						a.pause();
						a.currentTime = t.delay + Math.min( f * t.duration, t.duration - 0.01 );
					}
					return { f, pose: strip( poseOf( s.el ) ) };
				} ) : [];
			};
			const out = {};
			for ( const [ id, s ] of seen ) {
				out[ id ] = { seenAt: s.seenAt, visibleAt: s.visibleAt, first: strip( s.first ), firstChange: strip( s.firstChange ), easing: s.easing, start: s.start, secondAt: s.secondAt, end: s.end, loop: null !== s.end && now - s.end < 120, loops: loopsOf( s.el ), ...mediaOf( s.el ) };
			}
			for ( const [ id, s ] of seen ) {
				out[ id ].samples = samplesOf( s );
			}
			done( out );
		};
		requestAnimationFrame( tick );
	} );
}

// Sets the surface's state for the probe (lib/fill-open.mjs::openState), letting the motion the state starts play: the probe
// is sampling it, and an ended transition would read as a jump to the end pose.
export const openPlaying = ( page, opener, width ) => openState( page, opener, width, { settle: ( p ) => waitForMotion( p, { floor: 400, cap: 3000 } ) } );

// The page sweep: the first scroll after 1.5s, then 0.7 of the viewport every 700ms, ending 2.5s after the last scroll.
export const SWEEP = { afterMs: 1500, everyMs: 700, step: 0.7, settleMs: 2500 };

// Probes the entrances of every job (the skeleton's targets) on the draft at one width. The probe starts before the
// page's own scripts and the draft's open step, so a load animation and a single-page draft's view both play inside the
// window, and it sweeps down the page so a scroll entrance plays too (`sweep: null` keeps the page still). A surface that
// exists only while a draft state holds (a drawer, a mega-menu panel) passes its `opener` (lib/fill-open.mjs::stateOpener),
// and the page's state is set through `openWith` once the page has loaded, as the read does, so the entrances sampled are
// those of the open surface. A state that did not open (the opener's verdict says `ok: false`) samples nothing, never the
// closed page's motion; the verdict goes to `onOpen` so the caller can raise a row. Returns { id: raw probe result }.
export async function sampleEntrances( { url, jobs, open = null, opener = null, openWith = openPlaying, onOpen = null, width = 1440, windowMs = 4500, sweep = SWEEP, headless = true, external = false, mirror = {} } ) {
	const { chromium } = await loadChromium();
	const origin = new URL( url ).origin;
	const browser = await chromium.launch( { headless, args: [ '--hide-scrollbars' ] } );
	try {
		const ctx = await browser.newContext( { viewport: { width, height: 900 } } );
		await routeDraft( ctx, { origin, external, mirror } );
		const page = await ctx.newPage();
		const h = makeHelpers( page, 'draft', { cb: ( u ) => u, RESOLVE, onAction: null } );
		// Installed before the page's own scripts run, so an entrance that plays at load is seen from its first frame.
		await page.addInitScript( startProbe, [ jobs, RESOLVE, windowMs, sweep ] );
		await h.goto( url );
		if ( open ) {
			await h.clickText( open, { wait: 50 } );
		}
		const verdict = opener?.state ? await openWith( page, opener, width ) : null;
		verdict && onOpen?.( verdict );
		const raw = await page.evaluate( () => window.__fillProbe );
		return false === verdict?.ok ? {} : raw;
	} finally {
		await browser.close();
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
// { loops, box, marquee, smil } } } }, a job and width present in `loops` only when the element runs an endless
// animation, is a <marquee> or holds SVG animation elements there. `opened` is the opener's verdict at each width where
// the state was set ({ [width]: { ok, reason, ... } }); a width whose verdict is not ok sampled nothing.
export async function sampleMotion( { jobs, ...opts } ) {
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
	}
	// A job that runs motion at some width carries an entry at every width the element was found, so a width where the
	// render shows none is visible (`loops: []`).
	for ( const [ id, byWidth ] of Object.entries( found ) ) {
		if ( Object.values( byWidth ).some( ( r ) => r.loops?.length || r.marquee || r.smil?.length ) ) {
			loops[ id ] = Object.fromEntries( Object.entries( byWidth ).map( ( [ width, r ] ) => [ width, { loops: r.loops || [], box: r.box, marquee: r.marquee, smil: r.smil || [] } ] ) );
		}
	}
	return { entrances, loops, opened };
}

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
// `scroll` entrance timed from that moment; any other is a `load` entrance timed from first sight. delayMs and
// durationMs are rounded to STEP_MS, and a delay of two frames or less (JITTER_MS) is the 0 it measures as; the raw times
// are kept for a caller that knows the step the code uses. The distance is read from the pose at the first sampled
// frame; when that frame is already at rest (an entrance with no backwards fill, or a scroll entrance first seen at rest)
// the first frame that moved is used. An element that jumps from rest to its from-pose and holds there (a backwards fill
// through a delay) starts moving a frame before its second change, and the jump is its trigger, so the hold is its
// delay. `exactDelay` is false for a scroll entrance with no hold. Returns { trigger, delayMs, durationMs, delayRawMs, durationRawMs, distancePx, x,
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
	return {
		trigger,
		delayMs: delayRaw <= JITTER_MS ? 0 : toStep( delayRaw ),
		durationMs: Math.max( 0, toStep( raw.end - moveStart ) ),
		delayRawMs: Math.round( delayRaw ),
		durationRawMs: Math.round( raw.end - moveStart ),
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
