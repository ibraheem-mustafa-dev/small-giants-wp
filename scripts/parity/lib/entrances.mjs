// The load-entrance check for draft-live-walk.mjs (GAP-CHECKLIST.md section 15). What moves or fades in
// as a page loads, judged by what paints, not by how: a draft that reveals with a script (inline styles
// set from a timer) and a copy that reveals with a CSS animation compare on the same terms. Every block in
// the first screen (an element with its own words, or a picture) is sampled from DOMContentLoaded for
// `entranceWindow` ms (default 1600): its effective opacity and the transforms on it and its ancestors.
// A block's entrance is the time its pose first changed and the time it last changed.
// `sampleEntrances` is the one entrance sampler: the walker asks it for the words-keyed blocks above, and the computed route's Fill
// asks it for a probe (`probe`: jobs found by finder, the pose at the first sampled frame, the scroll sweep, loops), which
// the route shapes into the entrance it writes (computed-route/lib/fill-entrance.mjs::shapeEntrance).
import { AUTO_EXCLUDE } from './auto-walk.mjs';
import { traceRef, elementPath } from './ref-trace.mjs';
import { resolveFinder } from './collect.mjs';

const RESOLVE = resolveFinder.toString();

// The live side's ref arguments for sampleIn: [ refPrefix, traceSrc, pathSrc ], or null (the draft, or a walk with no refPrefix).
const traceArgs = ( side, cfg ) => ( 'live' === side && cfg.refPrefix ? [ cfg.refPrefix, traceRef.toString(), elementPath.toString() ] : null );
const excludeFor = ( side, cfg ) => [ ...AUTO_EXCLUDE, ...( cfg.auto?.exclude?.[ side ] || [] ).filter( ( e ) => 'string' === typeof e ) ];

async function sampleIn( [ rootSel, exclude, windowMs, trace, waitMs ] ) {
	const findRoot = () => ( rootSel ? [ ...document.querySelectorAll( rootSel ) ].find( ( e ) => e.getClientRects().length ) : document.body );
	// A region that opens with the action (a drawer, a panel) is waited for: its root shows a moment after the click.
	let root = findRoot();
	for ( let waited = 0; ! root && waited < waitMs; waited += 20 ) {
		// A poll interval: the region's root is looked for every 20 ms, up to waitMs.
		await new Promise( ( r ) => setTimeout( r, 20 ) );
		root = findRoot();
	}
	if ( ! root ) {
		return { loops: [], blocks: {}, refs: {} };
	}
	// A config rooted at one element (a footer) samples only it, exclusions aside.
	const ex = rootSel ? [] : exclude.flatMap( ( s ) => [ ...document.querySelectorAll( s ) ] );
	const blocks = new Map();
	for ( const el of root.querySelectorAll( '*' ) ) {
		if ( blocks.size >= 150 || ex.some( ( x ) => x.contains( el ) ) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test( el.tagName ) ) {
			continue;
		}
		const media = /^(IMG|PICTURE|VIDEO|SVG|CANVAS)$/i.test( el.tagName ) && ! el.parentElement.closest( 'picture, svg' );
		const words = [ ...el.childNodes ].some( ( n ) => 3 === n.nodeType && n.textContent.trim() );
		const r = el.getBoundingClientRect();
		if ( ( ! media && ! words ) || r.width < 2 || r.bottom <= 0 || r.top >= innerHeight ) {
			continue;
		}
		let key = media ? `media:${ ( el.getAttribute( 'alt' ) || el.getAttribute( 'aria-label' ) || el.currentSrc || '' ).toLowerCase().split( '/' ).pop().slice( 0, 40 ) }`
			: el.innerText.replace( /\s+/g, ' ' ).trim().toLowerCase().slice( 0, 40 );
		// A drawing with no name of its own (an inline icon: no alt, no aria-label, no source) is named by the control or link that holds it, then by its place
		// among the ones the same control holds, so the two sides pair icon with icon, never the first drawing of one side with the first of the other.
		if ( media && 'media:' === key ) {
			let holder = '';
			for ( let a = el.parentElement; a && a !== root && ! holder; a = a.parentElement ) {
				holder = ( a.getAttribute( 'aria-label' ) || ( /^(A|BUTTON)$/.test( a.tagName ) ? a.innerText : '' ) || '' ).replace( /\s+/g, ' ' ).trim().toLowerCase().slice( 0, 40 );
			}
			const base = `media:${ el.tagName.toLowerCase() }${ holder ? ` in ${ holder }` : '' }`;
			key = base;
			for ( let n = 2; blocks.has( key ); n++ ) {
				key = `${ base } #${ n }`;
			}
		}
		if ( key && ! blocks.has( key ) ) {
			blocks.set( key, el );
		}
	}
	const pose = ( el ) => {
		let op = 1;
		const tf = [];
		for ( let a = el; a && a !== document.documentElement; a = a.parentElement ) {
			const s = getComputedStyle( a );
			op *= parseFloat( s.opacity );
			tf.push( `${ s.transform }${ s.translate }${ s.scale }${ s.rotate }` );
		}
		return `${ Math.round( op * 20 ) / 20 }|${ tf.join( ',' ) }`;
	};
	// A page load counts from DOMContentLoaded; a region sampled during a state action (waitMs set) from now.
	const dcl = waitMs ? performance.now() : performance.getEntriesByType( 'navigation' )[ 0 ]?.domContentLoadedEventStart || 0;
	// The live side's blocks name their ref and path (ref-trace.mjs::traceRef), so a row maps back to one block. `trace`
	// is [ refPrefix, traceSrc, pathSrc ] on the live side, null otherwise.
	const refs = {};
	if ( trace ) {
		// eslint-disable-next-line no-new-func
		const tracer = new Function( `return (${ trace[ 1 ] });` )();
		for ( const [ key, el ] of blocks ) {
			const t = tracer( el, null, trace[ 0 ], trace[ 2 ] );
			if ( t ) {
				refs[ key ] = { ref: t.ref, block: t.block, path: t.path };
			}
		}
	}
	const track = [ ...blocks ].map( ( [ key, el ] ) => ( { key, el, last: pose( el ), start: null, end: null } ) );
	const t0 = performance.now();
	return new Promise( ( done ) => {
		const tick = () => {
			const t = Math.round( performance.now() - dcl );
			for ( const b of track ) {
				const p = pose( b.el );
				if ( p !== b.last ) {
					b.start ??= t;
					b.end = t;
					b.last = p;
				}
			}
			if ( performance.now() - t0 < windowMs ) {
				setTimeout( tick, 40 );
			} else {
				// A block still changing in the last 120ms is a loop (a ticker, a marquee, Ken Burns), not an
				// entrance: whether its next turn lands inside the window is chance. Loops are left out.
				const loops = track.filter( ( b ) => null !== b.end && t - b.end < 120 ).map( ( b ) => b.key );
				done( { loops, blocks: Object.fromEntries( track.map( ( b ) => [ b.key, null === b.start ? null : [ b.start, b.end ] ] ) ), refs } );
			}
		};
		tick();
	} );
}

// In-page. Starts polling every frame for every job (jobs: [{ id, finder }]) and stores a promise on window.__fillProbe
// that resolves with { id: { seenAt, visibleAt, first, firstChange, start, secondAt, end, loop, samples, playDelay, playDuration, frameGapMs } } for each element found. With a
// sweep, from sweep.afterMs after the surface is up the page scrolls down by sweep.step of the viewport height every sweep.everyMs until it
// reaches the bottom; the probe ends windowMs after the surface is up and sweep.settleMs after the last scroll, whichever is
// later. `visibleAt` is the first frame the element's box meets the viewport. A pose is the element's own opacity,
// transform, translate, scale, rotate, filter and clip-path: the block that animates is the element whose own pose
// changes, so a child moved only by its parent's animation is not an entrance of its own.
function startProbe( [ jobs, resolveSrc, windowMs, sweep, stepped ] ) {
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
	// The clock of the window and of the sweep starts when the caller has the surface up (window.__fillProbeUp), so a page that loads
	// slowly or a state that opens late is sampled for as long as a quick one. Poses are recorded from the first frame all the same.
	let t0 = Infinity;
	let lastScroll = Infinity;
	let scrolledToEnd = ! sweep;
	window.__fillProbeUp = () => {
		t0 = performance.now();
		lastScroll = t0;
	};
	// Under a held clock (`stepped`: the caller advances the page's fake time one frame at a time) scripts and frames run on that
	// clock, but CSS animations and transitions run on the browser's own timeline, so each is stepped here by the same time. One
	// first seen has had the frame just passed, as it has in a browser, so a transition the script retargets every frame moves.
	const born = new Map();
	const stepAnimations = ( now, gap ) => {
		for ( const a of document.getAnimations() ) {
			if ( ! born.has( a ) ) {
				born.set( a, 'running' === a.playState && a.timeline === document.timeline ? now - gap : null );
			}
			const from = born.get( a );
			if ( null !== from && 'finished' !== a.playState && a.effect ) {
				a.pause();
				if ( now - from >= a.effect.getComputedTiming().endTime ) {
					a.finish();
				} else {
					a.currentTime = now - from;
				}
			}
		}
	};
	window.__fillProbe = new Promise( ( done ) => {
		// `gap`: how long since the last frame. A stalled page runs its animations and scripts late, and the first frame after it can
		// still be read before they catch up, so a time read off a frame is only as exact as the longer of the two gaps before it.
		let last = performance.now();
		let gapBefore = 0;
		const tick = () => {
			const now = performance.now();
			const gap = now - last;
			last = now;
			stepped && stepAnimations( now, gap );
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
					// A held jump is timed from this second change, so frames late here count against its start as well.
					if ( null !== s.start && null === s.secondAt ) {
						s.secondAt = now;
						s.startGap = Math.max( s.startGap, gap, gapBefore );
					}
					s.startGap ??= Math.max( gap, gapBefore );
					s.start ??= now;
					if ( ! s.firstChange ) {
						s.firstChange = p;
						s.easing = easingOf( s.el );
					}
					s.end = now;
					s.endGap = Math.max( gap, gapBefore );
					s.lastKey = p.key;
				}
			}
			gapBefore = gap;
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
			// The distinct words an element draws: the trimmed text of every text node that has a box and is not hidden.
			const wordsOf = ( el ) => {
				const out = new Set();
				const walk = document.createTreeWalker( el, NodeFilter.SHOW_TEXT );
				for ( let n = walk.nextNode(); n && out.size < 100; n = walk.nextNode() ) {
					const text = n.textContent.replace( /\s+/g, ' ' ).trim();
					if ( text && n.parentElement.getClientRects().length && 'hidden' !== getComputedStyle( n.parentElement ).visibility ) {
						out.add( text.slice( 0, 200 ) );
					}
				}
				return [ ...out ];
			};
			const mediaOf = ( el ) => ( {
				words: wordsOf( el ),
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
			// What the draft's code gave the element's one-shot animations, read from the Animation objects (a transition is the element's
			// own state change, not an entrance): `playDelay`, null when it ran none or ran several with different delays, and
			// `playDuration`, how long they run for, null as well when they do not all start and end together.
			const playOf = ( s ) => {
				const timings = [ ...s.anims ].filter( ( a ) => undefined === a.transitionProperty && a.effect.getComputedTiming().duration > 0 ).map( ( a ) => a.effect.getComputedTiming() );
				const only = ( list ) => ( 1 === new Set( list ).size ? list[ 0 ] : null );
				const playDelay = only( timings.map( ( t ) => t.delay ) );
				return { playDelay, playDuration: null === playDelay ? null : only( timings.map( ( t ) => t.activeDuration ) ) };
			};
			const out = {};
			for ( const [ id, s ] of seen ) {
				out[ id ] = { ...playOf( s ), seenAt: s.seenAt, visibleAt: s.visibleAt, first: strip( s.first ), firstChange: strip( s.firstChange ), easing: s.easing, start: s.start, secondAt: s.secondAt, end: s.end, frameGapMs: Math.round( ( s.startGap ?? 0 ) + ( s.endGap ?? 0 ) ), loop: null !== s.end && now - s.end < 120, loops: loopsOf( s.el ), ...mediaOf( s.el ) };
			}
			for ( const [ id, s ] of seen ) {
				out[ id ].samples = samplesOf( s );
			}
			done( out );
		};
		requestAnimationFrame( tick );
	} );
}

// The page sweep: the first scroll after 1.5s, then 0.7 of the viewport every 700ms, ending 2.5s after the last scroll.
export const SWEEP = { afterMs: 1500, everyMs: 700, step: 0.7, settleMs: 2500 };

// Reloads the page and samples its entrances. The host's "Checking your browser" page is waited out
// first (a sample of it would read nothing), then the reload runs on the real page.
// A state-page draft's reload lands on its entry page, since its route lives in the logic's state, not the URL: `route`
// (the walker's helpers' `route`, given only for such a page) sets the route again. With a root (auto.root) the root is
// waited for while the route is set (up to `entranceWait` ms, default 15000) and sampled from when it shows, as a region is;
// with none the route is set first and the page sampled after it.
//
// With `probe` ({ jobs: [ { id, finder } ], windowMs, sweep, load, stepped }) the page is not reloaded: the probe is installed before
// the page's own scripts run (an entrance that plays at load is seen from its first frame), `load()` brings the page and its
// state up (the caller's goto, open click and opener), and the probe's raw record for each job found is returned:
// { id: { seenAt, visibleAt, first, firstChange, start, secondAt, end, loop, easing, loops, box, marquee, smil, samples } }.
export async function sampleEntrances( page, side, cfg, { route = null, probe = null } = {} ) {
	if ( probe ) {
		await page.addInitScript( startProbe, [ probe.jobs, RESOLVE, probe.windowMs, probe.sweep, probe.stepped ] );
		await probe.load();
		await page.evaluate( () => window.__fillProbeUp() );
		return page.evaluate( () => window.__fillProbe );
	}
	await page.reload( { waitUntil: 'domcontentloaded' } );
	for ( let t = 0; t < 50 && /checking your browser/i.test( await page.title().catch( () => '' ) ); t++ ) {
		// A poll interval: the host's "checking your browser" page is tried again every 300 ms, up to 15 s.
		await page.waitForTimeout( 300 );
	}
	const root = cfg.auto?.root?.[ side ] || null;
	const sample = ( waitMs ) => page.evaluate( sampleIn, [ root, excludeFor( side, cfg ), cfg.entranceWindow ?? 1600, traceArgs( side, cfg ), waitMs ] ).catch( () => null );
	let out;
	if ( route && root ) {
		[ out ] = await Promise.all( [ sample( cfg.entranceWait ?? 15000 ), route() ] );
	} else {
		route && await route();
		out = await sample( 0 );
	}
	await page.waitForLoadState( 'networkidle' ).catch( () => {} );
	return out;
}

// Samples what moves or fades in inside `rootSel` (a drawer or panel the state's action opens) from the moment it is called,
// during the action, not at page load (GAP-CHECKLIST.md section 26). Call it as the action fires: it waits up to
// `cfg.regionWait` ms (default 400) for the region to show, then samples for `cfg.regionWindow` ms (default 1200). Returns the
// same { loops, blocks, refs } as sampleEntrances, with times counted from the call, or null when the page was lost mid-sample.
export function sampleRegion( page, side, cfg, rootSel ) {
	return page.evaluate( sampleIn, [ rootSel, excludeFor( side, cfg ), cfg.regionWindow ?? 1200, traceArgs( side, cfg ), cfg.regionWait ?? 400 ] ).catch( () => null );
}

// The sampler's frame: two blocks that start and end within it move as one.
const STEP = 40;

// What a row says of a block the live side's sample does not hold.
export const NOT_HELD = 'not on the clone';

// Times from the side's own first entrance: a draft that renders its page by script after
// DOMContentLoaded starts everything later than a server-rendered copy, which is not a difference.
function fromFirst( side, loops ) {
	const starts = Object.entries( side ).filter( ( [ k, v ] ) => v && ! loops.has( k ) ).map( ( [ , v ] ) => v[ 0 ] );
	const t0 = starts.length ? Math.min( ...starts ) : 0;
	return Object.fromEntries( Object.entries( side ).map( ( [ k, v ] ) => [ k, v ? [ v[ 0 ] - t0, v[ 1 ] - t0 ] : null ] ) );
}

// One row per block whose entrance differs: animated on one side only, or a start or end more than
// `tol` ms apart (default 150). A block that moves in the draft and that the live sample does not hold at all
// (another name, not drawn, or outside the live root) is reported too, one row per draft timing, since a
// missing entrance looks the same to a visitor as a still one; one that moves in step with a block both sides
// move alike (a number or an icon riding a panel that slides in) is that block's movement, already compared.
// `elsewhere` is a live sample of the whole page,
// for telling those apart when `live` was rooted at one element: a block found there is compared with it. A
// draft block that stands still and is not held, and a block only live holds, are the word check's business.
export function compareEntrances( draft, live, tol = 150, elsewhere = null ) {
	if ( ! draft?.blocks || ! live?.blocks ) {
		return [];
	}
	const loops = new Set( [ ...draft.loops, ...live.loops, ...( elsewhere?.loops ?? [] ) ] );
	const wider = elsewhere?.blocks ? fromFirst( elsewhere.blocks, loops ) : {};
	const d = fromFirst( draft.blocks, loops );
	const l = fromFirst( live.blocks, loops );
	const fmt = ( v ) => ( v ? `${ v[ 0 ] }-${ v[ 1 ] }ms` : 'static' );
	const apart = ( a, b ) => !! a !== !! b || ( a && ( Math.abs( a[ 0 ] - b[ 0 ] ) > tol || Math.abs( a[ 1 ] - b[ 1 ] ) > tol ) );
	const unheld = new Map();
	// The draft timings both sides play alike.
	const alike = Object.keys( d ).filter( ( k ) => d[ k ] && ! loops.has( k ) && ! apart( d[ k ], l[ k ] ?? wider[ k ] ?? null ) ).map( ( k ) => d[ k ] );
	const inStep = ( a ) => alike.some( ( b ) => Math.abs( a[ 0 ] - b[ 0 ] ) <= STEP && Math.abs( a[ 1 ] - b[ 1 ] ) <= STEP );
	const rows = Object.keys( d ).filter( ( k ) => ! loops.has( k ) ).flatMap( ( k ) => {
		const a = d[ k ];
		const held = k in l ? l : k in wider ? wider : null;
		if ( ! held ) {
			a && ! inStep( a ) && ( unheld.get( fmt( a ) ) ?? unheld.set( fmt( a ), [] ).get( fmt( a ) ) ).push( k );
			return [];
		}
		const b = held[ k ];
		// The live block's ref and path (ref-traced walks), so the row maps back to one block as a style row does.
		return apart( a, b ) ? [ { kind: 'entrance', key: `entrance "${ k }"`, draft: fmt( a ), live: fmt( b ), ...( live.refs?.[ k ] || {} ) } ] : [];
	} );
	for ( const [ timing, keys ] of unheld ) {
		rows.push( { kind: 'entrance', key: `entrance "${ keys[ 0 ] }"${ keys.length > 1 ? ` and ${ keys.length - 1 } more` : '' }`, draft: timing, live: NOT_HELD } );
	}
	return rows;
}
