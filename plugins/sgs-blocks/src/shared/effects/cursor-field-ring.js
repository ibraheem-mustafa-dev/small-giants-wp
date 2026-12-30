/**
 * SGS motion: the cursor-field ring writer (Spec 38A FR-38A-34, FR-38A-47). Tier V.
 *
 * The `image-reveal` field type can carry a ring: the renderer's injected `span.sgs-motion-layer` with
 * `data-sgs-layer="cursor-field-ring"` (aria-hidden). This module writes the pointer's position inside the element, in
 * pixels, to `--sgs-ring-x` and `--sgs-ring-y` on that layer; `assets/css/fx-cursor-field.css` paints the ring, scales it
 * 0 to 1 while the element is hovered, and makes the position lag by transitioning the two registered properties over the
 * ring's lag. `cursor-field.js` writes the revealed circle's position; the circle and the ring move as one.
 *
 * Both start at the middle of the element's layout size (an entrance's scale does not change that size), so the first
 * entry slides them from there to the pointer. That start is written without easing: `data-sgs-ring-live`, set on the
 * layer and the emitter on the next frame, is what the stylesheet transitions the positions under, and it stays on. Until
 * the pointer has moved over the element, a resize writes the middle again. Leaving writes nothing, so ring and circle
 * shrink where they stood and the next entry slides them from there. Under reduced motion nothing is written, live.
 *
 * @package
 */

import { trackPointer, bindAll } from './pointer-track';

const LAYER = ':scope > .sgs-motion-layer[data-sgs-layer="cursor-field-ring"]';
const PROP_X = '--sgs-ring-x';
const PROP_Y = '--sgs-ring-y';
const CIRCLE_X = '--sgs-cursor-local-x';
const CIRCLE_Y = '--sgs-cursor-local-y';
const LIVE = 'data-sgs-ring-live';

/**
 * The ring layer the renderer injected into an emitter, or null.
 *
 * @param {HTMLElement} el Emitter element.
 * @return {HTMLElement|null} The layer.
 */
export function ringLayerOf( el ) {
	return el.querySelector( LAYER );
}

/**
 * One element's ring tracker; it does nothing when the element has no ring layer.
 *
 * @param {HTMLElement} el Emitter element.
 * @return {{start: Function, stop: Function}} Controller.
 */
function bindElement( el ) {
	const layer = ringLayerOf( el );
	if ( ! layer ) {
		return { start() {}, stop() {} };
	}
	let liveFrame = null;
	let resize = null;
	const place = ( x, y ) => {
		layer.style.setProperty( PROP_X, x.toFixed( 1 ) + 'px' );
		layer.style.setProperty( PROP_Y, y.toFixed( 1 ) + 'px' );
	};
	const placeMiddle = () => {
		const x = el.offsetWidth / 2;
		const y = el.offsetHeight / 2;
		place( x, y );
		el.style.setProperty( CIRCLE_X, x.toFixed( 1 ) + 'px' );
		el.style.setProperty( CIRCLE_Y, y.toFixed( 1 ) + 'px' );
	};
	const stopResize = () => {
		if ( null !== resize ) {
			resize.disconnect();
			resize = null;
		}
	};
	const tracker = trackPointer( el, {
		move( nx, ny ) {
			stopResize();
			const rect = el.getBoundingClientRect();
			place(
				nx * ( el.offsetWidth || rect.width ),
				ny * ( el.offsetHeight || rect.height )
			);
		},
		reset() {},
	} );
	return {
		start() {
			placeMiddle();
			if ( 'function' === typeof window.ResizeObserver ) {
				resize = new window.ResizeObserver( placeMiddle );
				resize.observe( el );
			}
			liveFrame = window.requestAnimationFrame( () => {
				liveFrame = null;
				layer.setAttribute( LIVE, '' );
				el.setAttribute( LIVE, '' );
			} );
			tracker.start();
		},
		stop() {
			tracker.stop();
			stopResize();
			if ( null !== liveFrame ) {
				window.cancelAnimationFrame( liveFrame );
				liveFrame = null;
			}
			layer.removeAttribute( LIVE );
			el.removeAttribute( LIVE );
		},
	};
}

/**
 * Bind the ring tracker on every emitter that has a ring layer.
 *
 * @param {HTMLElement[]} els Emitter elements.
 * @return {Function} Teardown.
 */
export function initCursorFieldRings( els ) {
	return bindAll( els, bindElement );
}
