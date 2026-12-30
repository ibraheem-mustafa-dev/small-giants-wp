/**
 * SGS motion: Ken Burns boot module (Spec 38A FR-38A-52). Tier V.
 *
 * The `@sgs/fx-ken-burns` script module the PHP motion registry enqueues when a page renders a block carrying
 * `data-sgs-fx` with `ken-burns` in its token list. The target is the element that paints the background or media
 * (the image, not the block's content). The emitter writes the layer's values as data attributes
 * (`data-sgs-fx-ken-burns-mode`, `-zoom-start`, `-zoom-end`, `-pan-direction`, `-duration` in milliseconds, `-easing`
 * and `-pause-control`); this module reads them and runs one Web Animations run on the registered channel owners
 * `--sgs-kb-s` (scale) and `--sgs-kb-x` / `--sgs-kb-y` (translate), which `assets/css/motion.css` composes into
 * `scale` and `translate` at rest (the emitter writes the start zoom there, so the first paint is already zoomed). Neither
 * run touches an animation property in CSS, so an entrance on the same element never replaces it.
 *
 * The run itself animates `transform` (`translate()` then `scale()`), which Chrome runs on the compositor thread: a custom
 * property cannot be, so animating `--sgs-kb-s` made the main thread restyle the hero on every frame. `transform` is
 * applied after the individual `translate` and `scale` properties, so the zoom multiplies with whatever the stylesheet
 * composes there (a hover or entrance scale, a background parallax's translate) instead of replacing it. The frames
 * carry the zoom as a ratio to the zoom the stylesheet already holds (the computed `--sgs-kb-s`), so the product is the
 * authored zoom at every moment, and the pan is divided by the element's own `scale` so it keeps its pixel size. An
 * element that also holds the `transform` channel (`data-sgs-mc` names it) would lose that value to a `transform`
 * animation, so it keeps the registered-property run (`values.channel` is `property`); an authored transform that nothing
 * animates is carried in the frames (`loop-transform.js`).
 *
 * - `loop` goes through the shared loop control (`animateLoop`): it alternates between the start and end zoom for ever,
 *   pausing off screen, while focus is inside its block and from the pause button.
 * - `zoom-out-once` is a single run from the start zoom to the end zoom that holds its last frame. It joins the same
 *   loop control (`registerLoop`), so it pauses off screen, with focus inside the block and from the pause button too.
 *
 * Both cancel under reduced motion and start again if the visitor lifts the preference.
 *
 * A motion layer's per-device off switch (`data-sgs-fx-off-<tier>`, `data-sgs-fx-disable-<tier>`) is honoured through
 * `bootGated`: at a tier where Ken Burns is off the element runs no loop and shows its resting state, crossing into
 * that tier destroys the loop, and leaving it builds the loop again.
 *
 * @package
 */

import {
	animateLoop,
	onReducedMotionChange,
	parseTime,
	prefersReducedMotion,
	registerLoop,
} from '@sgs/loop-control'; // eslint-disable-line import/no-unresolved -- a webpack external (script module `@sgs/loop-control`).
import { bootGated } from './off-switch';
import {
	positive,
	readChannel,
	readLift,
	readTurn,
	transformFrame,
} from './loop-transform';

const SELECTOR = '[data-sgs-fx~="ken-burns"]';
const PREFIX = 'data-sgs-fx-ken-burns-';
const DEFAULT_DURATION = 20000;
const DEFAULT_ZOOM_START = 108;
const DEFAULT_ZOOM_END = 100;
const LOOP_EASING = 'ease-in-out';
const ONCE_EASING = 'cubic-bezier(0.16, 1, 0.3, 1)';
const PAN_DIRECTIONS = [ 'none', 'left', 'right', 'up', 'down' ];
/** The pan is this share of the element's size, never more than the zoom leaves spare on a side. */
const PAN_SHARE = 0.02;
const LABEL = 'Pause background animation';

/** Stops the tier-gated run of every element, for a bfcache rebuild. */
let stopGated = () => {};

/**
 * One computed custom property's text (the emitter writes a tier's value there inside its media query), or ''.
 *
 * @param {HTMLElement} el   The element.
 * @param {string}      name Custom property name.
 * @return {string} The trimmed value.
 */
function custom( el, name ) {
	return window.getComputedStyle( el ).getPropertyValue( name ).trim();
}

/**
 * A zoom percentage: the computed custom property first, then the data attribute, then the fallback. A value outside
 * 100 to 200 counts as unreadable.
 *
 * @param {HTMLElement} el       The element.
 * @param {string}      name     `zoom-start` or `zoom-end`.
 * @param {number}      fallback Default.
 * @return {number} Percentage.
 */
function zoom( el, name, fallback ) {
	const sources = [
		custom( el, `--sgs-kb-${ name }` ),
		el.getAttribute( PREFIX + name ),
	];
	for ( const text of sources ) {
		const value = parseFloat( text );
		if ( Number.isFinite( value ) && value >= 100 && value <= 200 ) {
			return value;
		}
	}
	return fallback;
}

/**
 * An easing from the attribute: a CSS keyword, `cubic-bezier()` or `linear()` as written, or a `var(--token)` read
 * from the element's computed style (Web Animations cannot resolve `var()` itself).
 *
 * @param {HTMLElement} el       The element.
 * @param {string}      fallback Value when the attribute is empty or its token has no value.
 * @return {string} A CSS easing.
 */
function easing( el, fallback ) {
	const text = ( el.getAttribute( PREFIX + 'easing' ) || '' ).trim();
	const token = /^var\(\s*(--[\w-]+)/.exec( text );
	if ( token ) {
		const resolved = window
			.getComputedStyle( el )
			.getPropertyValue( token[ 1 ] )
			.trim();
		return resolved || fallback;
	}
	return text || fallback;
}

/**
 * The element's Ken Burns values: the computed custom properties `--sgs-kb-zoom-start`, `-zoom-end` and `-duration`
 * (which carry the tablet and mobile values), then the data attributes, then the defaults.
 *
 * @param {HTMLElement} el The Ken Burns element.
 * @return {Object} `mode`, `zoomStart` and `zoomEnd` (scale factors), `panX` and `panY` (px), the loop timing
 *                  (`period`, `phase`, `easing`, `direction`) that `animateLoop` reads, `channel` (`transform`, or
 *                  `property` when the element holds the transform channel), `base` (an authored transform the frames
 *                  are written in front of), `held` (the zoom the stylesheet holds at
 *                  rest, the computed `--sgs-kb-s`), `lift` (the element's own resting scale) and `turn` (its own resting
 *                  turn, in degrees).
 */
export function readKenBurns( el ) {
	const once = el.getAttribute( PREFIX + 'mode' ) === 'zoom-out-once';
	const start = zoom( el, 'zoom-start', DEFAULT_ZOOM_START );
	const end = zoom( el, 'zoom-end', DEFAULT_ZOOM_END );
	const direction = el.getAttribute( PREFIX + 'pan-direction' );
	const pan = PAN_DIRECTIONS.includes( direction ) ? direction : 'none';
	const spare = ( Math.max( start, end ) / 100 - 1 ) / 2;
	const share = Math.min( PAN_SHARE, spare );
	const x = Math.round( ( el.offsetWidth || 0 ) * share * 100 ) / 100;
	const y = Math.round( ( el.offsetHeight || 0 ) * share * 100 ) / 100;
	const attrPeriod = parseTime(
		el.getAttribute( PREFIX + 'duration' ),
		DEFAULT_DURATION
	);
	const period = parseTime( custom( el, '--sgs-kb-duration' ), attrPeriod );
	return {
		mode: once ? 'zoom-out-once' : 'loop',
		zoomStart: start / 100,
		zoomEnd: end / 100,
		panX: { left: -x, right: x }[ pan ] || 0,
		panY: { up: -y, down: y }[ pan ] || 0,
		period: period > 0 ? period : DEFAULT_DURATION,
		phase: 0,
		easing: easing( el, once ? ONCE_EASING : LOOP_EASING ),
		direction: 'alternate',
		...readChannel( el ),
		held: positive( custom( el, '--sgs-kb-s' ), 1 ),
		lift: readLift( el ),
		turn: readTurn( el ),
	};
}

/**
 * The two keyframes: the start zoom at rest, then the end zoom with the pan applied.
 *
 * On the compositor channel (the default) they animate `transform`, as a ratio to the zoom the stylesheet holds: the
 * zoom runs from `zoomStart / held` to `zoomEnd / held`, so the held zoom times the ratio is the authored zoom, and the
 * pan is the authored pixels divided by the element's own scale.
 *
 * @param {Object} values The result of `readKenBurns`.
 * @return {Object[]} Two keyframes: `transform` on the compositor channel, else `--sgs-kb-s`, plus `--sgs-kb-x` and
 *                    `--sgs-kb-y` when the pan moves that axis.
 */
export function kenBurnsKeyframes( values ) {
	if ( values.channel !== 'property' ) {
		const { held, lift, turn, base } = values;
		return [
			transformFrame( {
				scale: values.zoomStart,
				held,
				lift,
				turn,
				base,
			} ),
			transformFrame( {
				scale: values.zoomEnd,
				x: `${ values.panX }px`,
				y: `${ values.panY }px`,
				held,
				lift,
				turn,
				base,
			} ),
		];
	}
	const from = { '--sgs-kb-s': String( values.zoomStart ) };
	const to = { '--sgs-kb-s': String( values.zoomEnd ) };
	if ( values.panX !== 0 ) {
		from[ '--sgs-kb-x' ] = '0px';
		to[ '--sgs-kb-x' ] = `${ values.panX }px`;
	}
	if ( values.panY !== 0 ) {
		from[ '--sgs-kb-y' ] = '0px';
		to[ '--sgs-kb-y' ] = `${ values.panY }px`;
	}
	return [ from, to ];
}

/**
 * One zoom-out-once run under the loop control: a single Web Animations run that holds its last frame.
 *
 * @param {HTMLElement} el           The Ken Burns element.
 * @param {boolean}     pauseControl Create the pause button.
 * @return {{destroy: Function}} Controller.
 */
function runOnce( el, pauseControl ) {
	let animation = null;

	const stop = () => {
		if ( animation ) {
			animation.cancel();
			animation = null;
		}
	};

	const control = registerLoop( el, {
		pauseControl,
		label: LABEL,
		onPausedChange: ( paused ) => {
			if ( ! animation ) {
				return;
			}
			if ( paused ) {
				animation.pause();
			} else if ( animation.playState === 'paused' ) {
				animation.play();
			}
		},
	} );

	const start = () => {
		if ( animation || prefersReducedMotion() || ! el.animate ) {
			return;
		}
		const values = readKenBurns( el );
		animation = el.animate( kenBurnsKeyframes( values ), {
			duration: values.period,
			easing: values.easing,
			fill: 'forwards',
		} );
		if ( control.isPaused() ) {
			animation.pause();
		}
	};

	const stopReduced = onReducedMotionChange( ( reduced ) => {
		if ( reduced ) {
			stop();
		} else {
			start();
		}
	} );
	start();

	return {
		destroy() {
			stopReduced();
			stop();
			control.destroy();
		},
	};
}

function boot() {
	stopGated = bootGated( 'ken-burns', SELECTOR, ( el ) => {
		const pauseControl =
			el.getAttribute( PREFIX + 'pause-control' ) === 'true';
		const run =
			readKenBurns( el ).mode === 'zoom-out-once'
				? runOnce( el, pauseControl )
				: animateLoop( el, {
						read: () => readKenBurns( el ),
						keyframes: kenBurnsKeyframes,
						pauseControl,
						label: LABEL,
				  } );
		return () => run.destroy();
	} );
}

function teardown() {
	stopGated();
	stopGated = () => {};
}

if ( 'loading' === document.readyState ) {
	document.addEventListener( 'DOMContentLoaded', boot, { once: true } );
} else {
	boot();
}

// A bfcache restore skips module code, so rebuild against the restored DOM.
window.addEventListener( 'pageshow', ( event ) => {
	if ( event.persisted ) {
		teardown();
		boot();
	}
} );
