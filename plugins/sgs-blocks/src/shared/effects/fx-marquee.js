/**
 * SGS motion: marquee boot module (Spec 38A FR-38A-44). Tier V.
 *
 * The one marquee runtime, serving `sgs/brand-strip` and `sgs/trust-bar`. The `@sgs/fx-marquee` script module the PHP
 * motion registry enqueues when a page renders a block carrying `data-sgs-fx` with `marquee` in its token list.
 *
 * Markup contract (printed by the block's render.php): inside the block root, one element marked
 * `data-sgs-marquee-set` holds the items. This module clones that set, appends the copies after it (aria-hidden, their
 * links and buttons at tabindex=-1 so a linked logo never takes focus, still live to the pointer), and runs the same Web Animations loop on every copy through the shared
 * loop control (`@sgs/loop-control`): the `translate` property (x, or y for a vertical marquee) runs from 0 to minus
 * one set pitch. `translate` is animated directly, not through a custom property, because Chrome runs it on the
 * compositor thread: an animated custom property is recomputed on the main thread every frame, which kept a page with a
 * strip restyling at 60 frames a second while idle. A set and its copies carry no other `translate` (the stylesheet
 * composes none onto them: `fx-marquee.css` gives the lane's children only this animation), so the animation replaces
 * nothing; a Web Animations `translate` is not an inline `style` declaration, so the no-inline-style rule holds.
 * One pitch is the distance between a set and its copy, so the loop is seamless at any item count or width.
 *
 * Controls, each read from a custom property of the same name when the emitter writes one (the per-device fields)
 * and otherwise from the data attribute:
 *   speed          px/s, the one pace control; the loop time is the measured pitch divided by it, re-measured when the
 *                  set or root resizes.
 *   direction      left, right, up or down.
 *   hoverRate      playback rate while a mouse or pen is over the block: 1 no change, 0 pauses.
 *   touchPause     off, tap (a tap pauses, the next tap resumes; the default) or hold (paused only while a finger is down).
 *   edgeFade       fade the two ends; edgeFadeWidth is the fade's size as a percentage of the root.
 *   belowBreakpoint always, tablet (1023px and below), mobile (767px and below) or overflow; static outside the range.
 *                  `overflow` runs at every width, but only while one un-duplicated set is wider (or taller) than the root.
 *                  Until it has measured, the head gate holds it in a one-row layout that is its authored look while the
 *                  set fits (`data-sgs-marquee-hold`); a set that fits then keeps that look and one that does not runs.
 *   pauseControl   the pause button; off by default. Hover and keyboard-focus pause do not depend on it.
 *                  Keyboard focus that lands on an item outside the window moves the paused loop to show it.
 *   reducedMotionMode  what the strip shows under reduced motion: `wrap` (every item, wrapped; the default) or `swap`
 *                  (one line of whole items replaced by the next group every `swapInterval` seconds, no movement;
 *                  `marquee-swap.js`).
 *
 * When the marquee cannot run (reduced motion, off at this device tier, outside the range, no Web Animations) nothing is cloned or animated and
 * the block keeps its static layout, so every item stays visible. Under reduced motion a strip set to `swap` runs
 * `marquee-swap.js` instead, inside the same range and device-tier rules.
 *
 * @package
 */

/* eslint-disable import/no-unresolved -- a webpack external (script module `@sgs/loop-control`). */
import {
	animateLoop,
	onReducedMotionChange,
	prefersReducedMotion,
} from '@sgs/loop-control';
/* eslint-enable import/no-unresolved */
import { isEffectOffAtThisTier } from './off-switch';
import { QUERY_MOBILE, QUERY_TABLET } from '../../utils/breakpoints';
import { layoutBox, layoutScale } from '../layout-box';
import { createSwap, swapSeconds } from './marquee-swap';

const SELECTOR = '[data-sgs-fx~="marquee"]';
const SET = '[data-sgs-marquee-set]';
const CLONE_ATTR = 'data-sgs-marquee-clone';
const PREFIX = 'data-sgs-fx-marquee-';
const HOLD_ATTR = 'data-sgs-marquee-hold';
const CAP_ATTR = 'data-sgs-marquee-capped';
const IMAGE_WAIT_MS = 1500;
// Clear room in px an item with keyboard focus keeps from the window's ends, for its focus ring.
const FOCUS_CLEARANCE = 8;
const DEFAULT_SPEED = 40;
const DEFAULT_FADE = 5;
const TOUCH_MODES = [ 'off', 'tap', 'hold' ];
const DEFAULT_TOUCH_PAUSE = 'tap';
const BELOW = { tablet: QUERY_TABLET, mobile: QUERY_MOBILE };
const VERTICAL = [ 'up', 'down' ];
const REVERSED = [ 'right', 'down' ];

let registered = [];

function number( text ) {
	const value = parseFloat( text );
	return Number.isFinite( value ) ? value : null;
}

/**
 * The marquee's settings for one block root.
 *
 * @param {HTMLElement} root The element carrying the `marquee` token.
 * @return {Object} `speed`, `direction`, `hoverRate`, `touchPause`, `edgeFade`, `edgeFadeWidth`,
 *                  `below`, `pauseControl`, `reducedMotionMode` and `swapInterval`, with the defaults filled in.
 */
export function readMarquee( root ) {
	const style = window.getComputedStyle( root );
	const attr = ( key ) => root.getAttribute( PREFIX + key );
	const read = ( key ) => {
		const prop = style.getPropertyValue( `--sgs-marquee-${ key }` ).trim();
		return number( prop !== '' ? prop : attr( key ) );
	};
	const direction = attr( 'direction' );
	const below = attr( 'below-breakpoint' );
	const speed = read( 'speed' );
	const touchPause = attr( 'touch-pause' );
	const hoverRate = read( 'hover-rate' );
	const fade = read( 'edge-fade-width' );
	return {
		speed: speed !== null && speed > 0 ? speed : DEFAULT_SPEED,
		direction: [ 'left', 'right', 'up', 'down' ].includes( direction )
			? direction
			: 'left',
		hoverRate:
			hoverRate !== null && hoverRate >= 0 && hoverRate < 1
				? hoverRate
				: 1,
		touchPause: TOUCH_MODES.includes( touchPause )
			? touchPause
			: DEFAULT_TOUCH_PAUSE,
		edgeFade: attr( 'edge-fade' ) === 'true',
		edgeFadeWidth:
			fade !== null && fade >= 0 && fade <= 50 ? fade : DEFAULT_FADE,
		below: [ 'tablet', 'mobile', 'overflow' ].includes( below )
			? below
			: 'always',
		pauseControl: attr( 'pause-control' ) === 'true',
		reducedMotionMode:
			attr( 'reduced-motion-mode' ) === 'swap' ? 'swap' : 'wrap',
		swapInterval: swapSeconds( attr( 'swap-interval' ) ),
	};
}

/**
 * A running marquee carries its items past continuously, so a per-item scroll entrance has no meaning there: an item
 * still waiting for the reveal module is shown now. The copies are cloned from this state; the reveal module never
 * sees them, so a copy that kept the hidden start state would stay invisible. `fx-marquee.css` stops the stylesheet
 * entrance animation inside the running lane; a multi-keyframe entrance is played by `assets/js/motion-keyframes.js`
 * once `data-sgs-in` appears, so its target is also marked played (`data-sgs-me-kf`), which that module skips.
 *
 * @param {Element} set The marquee set.
 */
function settleEntrances( set ) {
	const pending = '[data-sgs-me~="scroll"]:not([data-sgs-in])';
	const items = Array.from( set.querySelectorAll( pending ) );
	if ( set.matches( pending ) ) {
		items.push( set );
	}
	items.forEach( ( el ) => {
		el.setAttribute( 'data-sgs-in', '' );
		if ( el.hasAttribute( 'data-sgs-me-keyframes' ) ) {
			el.setAttribute( 'data-sgs-me-kf', 'played' );
		}
	} );
}

function makeClone( set ) {
	const clone = set.cloneNode( true );
	clone.removeAttribute( 'data-sgs-marquee-set' );
	clone.setAttribute( CLONE_ATTR, '' );
	clone.setAttribute( 'aria-hidden', 'true' );
	// The copies are what a visitor sees for most of the loop, so they stay live to the pointer (an item's hover look
	// and a logo's link work on every copy); aria-hidden keeps them out of the accessibility tree and tabindex=-1
	// below keeps their links and buttons out of the tab order. `inert` would also block the pointer.
	clone
		.querySelectorAll( '[id]' )
		.forEach( ( el ) => el.removeAttribute( 'id' ) );
	clone
		.querySelectorAll( 'a, button, input, select, textarea, [tabindex]' )
		.forEach( ( el ) => el.setAttribute( 'tabindex', '-1' ) );
	return clone;
}

function waitForImages( set ) {
	const pending = [];
	set.querySelectorAll( 'img' ).forEach( ( img ) => {
		if ( ! img.complete ) {
			pending.push(
				new Promise( ( resolve ) => {
					img.addEventListener( 'load', resolve, { once: true } );
					img.addEventListener( 'error', resolve, { once: true } );
				} )
			);
		}
	} );
	if ( pending.length === 0 ) {
		return Promise.resolve();
	}
	// Capped: a lazy logo outside the viewport may never fetch, and an uncapped wait would leave the strip unmeasured.
	return Promise.race( [
		Promise.all( pending ),
		new Promise( ( resolve ) => setTimeout( resolve, IMAGE_WAIT_MS ) ),
	] );
}

/**
 * Run the marquee on one block root.
 *
 * @param {HTMLElement} root The element carrying the `marquee` token.
 * @return {{destroy: Function}|null} Controller, or null when the root holds no set.
 */
export function createMarquee( root ) {
	const original = root.querySelector( SET );
	if ( ! original ) {
		return null;
	}
	const lane = original.parentElement;
	let settings = readMarquee( root );
	let copies = [];
	let loops = [];
	let pitch = 0;
	let destroyed = false;
	let measured = { size: 0, view: 0 };
	let observer = null;
	const state = { period: 1000, distance: 0, axis: 'x' };
	const queries = [];
	let swap = null;

	const clones = () =>
		Array.from( lane.querySelectorAll( `:scope > [${ CLONE_ATTR }]` ) );
	const rangeMatches = () => {
		const query = BELOW[ settings.below ];
		return ! query || window.matchMedia( query ).matches;
	};
	// A motion layer's per-device off switch (Spec 38A FR-38A-23) is read live. The `below` range listeners above sit at
	// 767/768 and 1023/1024, the same edges as the device tiers, so a tier change always re-runs `layout`.
	const canRun = () =>
		! prefersReducedMotion() &&
		! isEffectOffAtThisTier( root, 'marquee' ) &&
		typeof original.animate === 'function' &&
		rangeMatches();

	function unmark() {
		root.removeAttribute( 'data-sgs-marquee' );
		root.removeAttribute( HOLD_ATTR );
		root.removeAttribute( CAP_ATTR );
		lane.removeAttribute( 'data-sgs-marquee-lane' );
		root.style.removeProperty( '--sgs-marquee-fade-size' );
	}

	// The reduced-motion swap runs where the loop would have, so the range and the device-tier switch still apply to it.
	const swapWanted = () =>
		prefersReducedMotion() &&
		'swap' === settings.reducedMotionMode &&
		! isEffectOffAtThisTier( root, 'marquee' ) &&
		rangeMatches();

	function stopSwap() {
		if ( swap ) {
			swap.destroy();
			swap = null;
		}
	}

	function runSwap() {
		if ( ! swap ) {
			swap = createSwap( {
				root,
				set: original,
				seconds: settings.swapInterval,
				touchPause: settings.touchPause,
				pauseControl: settings.pauseControl,
			} );
		}
		swap.refresh();
	}

	function stopLoops() {
		loops.forEach( ( loop ) => loop.destroy() );
		loops = [];
		clones().forEach( ( clone ) => clone.remove() );
		copies = [];
	}

	function teardown() {
		stopLoops();
		unmark();
	}

	function fadeSize() {
		if ( settings.edgeFade ) {
			root.style.setProperty(
				'--sgs-marquee-fade-size',
				`${ settings.edgeFadeWidth }%`
			);
		} else {
			root.style.removeProperty( '--sgs-marquee-fade-size' );
		}
	}

	let resting = { gaps: 0, padding: 0, width: 0, seam: false };

	// The elements from the lane up to the root: their padding and gaps shape the items' resting layout.
	function restingChain() {
		const chain = [];
		for ( let el = lane; el; el = el.parentElement ) {
			chain.push( window.getComputedStyle( el ) );
			if ( el === root ) {
				break;
			}
		}
		return chain;
	}

	function restingPadding( vertical ) {
		return restingChain().reduce( ( sum, style ) => {
			const start =
				parseFloat( vertical ? style.paddingTop : style.paddingLeft ) ||
				0;
			const end =
				parseFloat(
					vertical ? style.paddingBottom : style.paddingRight
				) || 0;
			return sum + start + end;
		}, 0 );
	}

	// The running layout drops the gaps between items, so the widest gap in the chain stands in for the resting one.
	// Only items that take part in the layout have a gap beside them: an item hidden by its own rule (a strip's claim the
	// draft draws at some widths only) adds none.
	function restingGaps( vertical ) {
		const gap = Math.max(
			0,
			...restingChain().map(
				( style ) =>
					parseFloat( vertical ? style.rowGap : style.columnGap ) || 0
			)
		);
		const laidOut = Array.from( original.children ).filter( ( item ) => 'none' !== window.getComputedStyle( item ).display );
		return gap * Math.max( 0, laidOut.length - 1 );
	}

	// The set's own padding, where the static layout gives the set a box (a `display: contents` set has none).
	function restingSetPadding( vertical ) {
		const style = window.getComputedStyle( original );
		if ( 'contents' === style.display ) {
			return 0;
		}
		return (
			( parseFloat( vertical ? style.paddingTop : style.paddingLeft ) || 0 ) +
			( parseFloat( vertical ? style.paddingBottom : style.paddingRight ) || 0 )
		);
	}

	// The room the items need in the static layout, without its padding: each item's own size and margins, plus the
	// resting gaps. The running set's size is not that sum, since it holds its own gaps and any closing separator that
	// shows only while the marquee runs.
	function restingNeed( vertical ) {
		const items = Array.from( original.children );
		if ( resting.seam ) {
			items.pop();
		}
		const sides = vertical
			? [ 'marginTop', 'marginBottom' ]
			: [ 'marginLeft', 'marginRight' ];
		return items.reduce( ( sum, item ) => {
			const style = window.getComputedStyle( item );
			if ( 'none' === style.display ) {
				return sum;
			}
			const box = layoutBox( item );
			return sides.reduce(
				( total, side ) => total + ( parseFloat( style[ side ] ) || 0 ),
				sum + ( vertical ? box.height : box.width )
			);
		}, resting.gaps );
	}

	function measure( vertical ) {
		const first = layoutBox( original );
		const size = vertical ? first.height : first.width;
		const viewport = layoutBox( root );
		const view = vertical ? viewport.height : viewport.width;
		return { size, view };
	}

	function pitchOf( vertical, size ) {
		const second = copies[ 1 ];
		if ( second ) {
			const a = original.getBoundingClientRect();
			const b = second.getBoundingClientRect();
			const scale = layoutScale( original );
			const delta = vertical
				? ( b.top - a.top ) / scale.y
				: ( b.left - a.left ) / scale.x;
			if ( Number.isFinite( delta ) && delta > 0 ) {
				return delta;
			}
		}
		const style = window.getComputedStyle( lane );
		const gap = parseFloat( vertical ? style.rowGap : style.columnGap );
		return size + ( Number.isFinite( gap ) ? gap : 0 );
	}

	function start( loopOptions ) {
		return copies.map( ( copy ) =>
			animateLoop( copy, {
				read: () => ( {
					period: state.period,
					phase: 0,
					easing: 'linear',
					direction: REVERSED.includes( settings.direction )
						? 'reverse'
						: 'normal',
				} ),
				keyframes: () => {
					const end = `-${ state.distance }px`;
					return 'y' === state.axis
						? [
								{ translate: '0px 0px' },
								{ translate: `0px ${ end }` },
						  ]
						: [
								{ translate: '0px 0px' },
								{ translate: `${ end } 0px` },
						  ];
				},
				// Every copy takes its visibility from the block root, so the copies pause and run together.
				observe: root,
				...loopOptions,
			} )
		);
	}

	// Keyboard focus pauses the loop wherever it stands, which can leave the focused item outside the root's clipped
	// window, its ring and focus shadow unseen. The loop is moved so the item sits in the middle of the window.
	function revealFocused() {
		const target = original.ownerDocument.activeElement;
		if ( ! loops.length || ! original.contains( target ) ) {
			return;
		}
		// A click or tap focuses a link too, and leaves the strip where the visitor pointed.
		if ( ! target.matches( ':focus-visible' ) ) {
			return;
		}
		const item = Array.from( original.children ).find( ( child ) =>
			child.contains( target )
		);
		const vertical = 'y' === state.axis;
		const view = root.getBoundingClientRect();
		const box = item.getBoundingClientRect();
		const scale = layoutScale( original )[ state.axis ];
		const room = ( vertical ? view.height : view.width ) / scale;
		const size = ( vertical ? box.height : box.width ) / scale;
		const from =
			( vertical ? box.top - view.top : box.left - view.left ) / scale;
		const edge = Math.max(
			FOCUS_CLEARANCE,
			settings.edgeFade ? ( room * settings.edgeFadeWidth ) / 100 : 0
		);
		if ( from >= edge && from + size <= room - edge ) {
			return;
		}
		const moved = window
			.getComputedStyle( original )
			.translate?.split( ' ' )[ vertical ? 1 : 0 ];
		const wanted =
			( parseFloat( moved ) || 0 ) + ( room - size ) / 2 - from;
		// Short of either end: a full pitch is the start of the next turn.
		const progress = Math.min(
			0.9999,
			Math.max( 0.0001, -wanted / state.distance )
		);
		const time =
			( REVERSED.includes( settings.direction )
				? 1 - progress
				: progress ) * state.period;
		loops.forEach( ( loop ) => loop.seek( time ) );
		// A vertical strip moves the item up or down the page too.
		if ( vertical ) {
			target.scrollIntoView?.( { block: 'nearest', inline: 'nearest' } );
		}
	}

	function layout( force = true ) {
		if ( destroyed ) {
			return;
		}
		settings = readMarquee( root );
		if ( ! canRun() ) {
			teardown();
			if ( swapWanted() ) {
				runSwap();
			} else {
				stopSwap();
			}
			return;
		}
		stopSwap();
		const vertical = VERTICAL.includes( settings.direction );
		// The set is measured in the running layout, which is also what an `overflow` strip shows at rest (one
		// non-wrapping row): a block can keep the set out of its static layout until the marquee runs (the trust bar's
		// track is `display: contents` until then), so the marks go on first.
		// The head gate holds an `overflow` strip in a one-row layout that shows its authored look while its items fit
		// (`data-sgs-marquee-hold`, assets/css/fx-marquee.css). The hold comes off for the measuring below; no frame is
		// painted in between.
		const held = root.hasAttribute( HOLD_ATTR );
		root.removeAttribute( HOLD_ATTR );
		// Read while the static layout still applies: the running layout has its own gap.
		// The head gate may already have marked the root, so the marks come off while measuring and go back after.
		if ( 0 === loops.length ) {
			const rootMark = root.getAttribute( 'data-sgs-marquee' );
			const laneMark = lane.getAttribute( 'data-sgs-marquee-lane' );
			root.removeAttribute( 'data-sgs-marquee' );
			root.removeAttribute( CAP_ATTR );
			lane.removeAttribute( 'data-sgs-marquee-lane' );
			resting = {
				gaps: restingGaps( vertical ),
				padding:
					restingPadding( vertical ) + restingSetPadding( vertical ),
				width: layoutBox( root ).width,
				seam:
					!! original.lastElementChild &&
					'none' ===
						window.getComputedStyle( original.lastElementChild )
							.display,
			};
			if ( null !== rootMark ) {
				root.setAttribute( 'data-sgs-marquee', rootMark );
			}
			if ( null !== laneMark ) {
				lane.setAttribute( 'data-sgs-marquee-lane', laneMark );
			}
		}
		// The set is measured in the running layout: a block can keep the set out of its static layout until the
		// marquee runs (the trust bar's track is `display: contents` until then), so the marks go on first.
		root.setAttribute( 'data-sgs-marquee', 'on' );
		lane.setAttribute( 'data-sgs-marquee-lane', 'on' );
		settleEntrances( original );
		const { size, view } = measure( vertical );
		if ( size <= 0 ) {
			// Not laid out yet (a hidden ancestor, an image still loading); the resize observer calls back in. A held
			// strip stays as painted, so it does not snap when it is shown; a block that is not running yet goes back
			// to its static layout meanwhile.
			if ( held ) {
				root.setAttribute( HOLD_ATTR, '' );
			} else if ( 0 === loops.length ) {
				unmark();
			}
			return;
		}
		// Half a pixel of room for the rounding in a sum of item sizes.
		if (
			'overflow' === settings.below &&
			restingNeed( vertical ) <= view - resting.padding + 0.5
		) {
			// The un-duplicated set fits: nothing to scroll, and the block's own layout is all that is left. The hold
			// painted that layout already (same positions), so nothing moves. The copies are never measured, so the
			// resize observer's callback cannot loop on them.
			teardown();
			return;
		}
		if (
			! force &&
			loops.length > 0 &&
			size === measured.size &&
			view === measured.view
		) {
			return;
		}
		measured = { size, view };
		const wanted = Math.max( 2, Math.ceil( view / size ) + 1 );
		const rebuilt =
			copies.length !== wanted || state.axis !== ( vertical ? 'y' : 'x' );
		const previous = loops;
		if ( rebuilt ) {
			clones().forEach( ( clone ) => clone.remove() );
			copies = [ original ];
			let last = original;
			for ( let i = 1; i < wanted; i++ ) {
				const clone = makeClone( original );
				last.after( clone );
				copies.push( clone );
				last = clone;
			}
		}
		state.axis = vertical ? 'y' : 'x';
		root.setAttribute( 'data-sgs-marquee', 'on' );
		lane.setAttribute( 'data-sgs-marquee-lane', 'on' );
		// A root sized by its content (a grid cell that does not stretch it) grows once the copies stand beside the set: it
		// would overflow its cell, then measure as fitting and stop, shrink and start again without end. The cap holds it to
		// the room its container gives it.
		if ( 0 === loops.length && ! vertical ) {
			root.toggleAttribute(
				CAP_ATTR,
				layoutBox( root ).width > resting.width + 0.5
			);
		}
		fadeSize();
		pitch = pitchOf( vertical, size );
		state.distance = pitch;
		state.period = Math.max( 100, ( pitch / settings.speed ) * 1000 );
		if ( rebuilt ) {
			// The new loops register before the old ones go, so the root's pause button and a visitor pause survive.
			loops = start( {
				hoverRate: settings.hoverRate,
				touchPause: settings.touchPause,
				pauseControl: settings.pauseControl,
				label: 'Pause scrolling',
			} );
			previous.forEach( ( loop ) => loop.destroy() );
		} else {
			loops.forEach( ( loop ) => loop.rebuild() );
		}
		// A rebuilt loop starts from the beginning, under a focus that may sit further along.
		revealFocused();
	}

	function boot() {
		waitForImages( original ).then( () => {
			if ( destroyed ) {
				return;
			}
			layout();
			if (
				'overflow' === settings.below &&
				window.document.fonts &&
				window.document.fonts.ready
			) {
				// A web font that arrives after the measuring changes the row's width without resizing the root.
				window.document.fonts.ready.then( () => layout( false ) );
			}
			if ( typeof window.ResizeObserver === 'function' ) {
				observer = new window.ResizeObserver( () => layout( false ) );
				observer.observe( root );
				observer.observe( original );
			}
		} );
	}

	const stopReduced = onReducedMotionChange( layout );
	[ BELOW.tablet, BELOW.mobile ].forEach( ( text ) => {
		const query = window.matchMedia( text );
		if ( typeof query.addEventListener === 'function' ) {
			query.addEventListener( 'change', layout );
			queries.push( query );
		}
	} );
	original.addEventListener( 'focusin', revealFocused );
	boot();

	return {
		destroy() {
			destroyed = true;
			original.removeEventListener( 'focusin', revealFocused );
			stopReduced();
			queries.forEach( ( query ) =>
				query.removeEventListener( 'change', layout )
			);
			if ( observer ) {
				observer.disconnect();
			}
			stopSwap();
			teardown();
		},
	};
}

function bootAll() {
	// The head gate (`assets/js/marquee-ready-gate.js`) keeps the marks it set only while this module has booted.
	window.sgsMarqueeArmed = true;
	document.querySelectorAll( SELECTOR ).forEach( ( root ) => {
		const marquee = createMarquee( root );
		if ( marquee ) {
			registered.push( marquee );
		}
	} );
}

function teardownAll() {
	registered.forEach( ( marquee ) => marquee.destroy() );
	registered = [];
}

if ( 'loading' === document.readyState ) {
	document.addEventListener( 'DOMContentLoaded', bootAll, { once: true } );
} else {
	bootAll();
}

// A bfcache restore skips module code, so rebuild against the restored DOM.
window.addEventListener( 'pageshow', ( event ) => {
	if ( event.persisted ) {
		teardownAll();
		bootAll();
	}
} );
