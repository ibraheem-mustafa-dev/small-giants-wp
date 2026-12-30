/**
 * SGS motion: the cursor-field ring writer (Spec 38A FR-38A-34, FR-38A-47). Tier V.
 *
 * The `image-reveal` field type can carry a ring: the renderer's injected `span.sgs-motion-layer` with
 * `data-sgs-layer="cursor-field-ring"` (aria-hidden). This module writes the pointer's position inside the element, in
 * pixels, to `--sgs-ring-x` and `--sgs-ring-y` on that layer; `assets/css/fx-cursor-field.css` paints the ring, scales it
 * 0 to 1 while the element is hovered, and makes the position lag by transitioning the two registered properties over the
 * ring's lag. `cursor-field.js` writes the revealed circle's position; the circle and the ring move as one.
 *
 * Until the pointer moves over the element this module writes no position: the stylesheet stands the ring on the circle,
 * whose resting point `cursor-field.js` owns, so the first entry slides both from there to the pointer. That start is not
 * eased: `data-sgs-ring-live`, set on the layer and the emitter on the next frame, is what the stylesheet transitions the
 * positions under, and it stays on. Leaving writes nothing, so ring and circle shrink where they stood and the next entry
 * slides them from there. Under reduced motion nothing is written, live.
 *
 * @package
 */

import { trackPointer, bindAll } from './pointer-track';

const LAYER = ':scope > .sgs-motion-layer[data-sgs-layer="cursor-field-ring"]';
const PROP_X = '--sgs-ring-x';
const PROP_Y = '--sgs-ring-y';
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
	const tracker = trackPointer( el, {
		move( nx, ny ) {
			const rect = el.getBoundingClientRect();
			const x = nx * ( el.offsetWidth || rect.width );
			const y = ny * ( el.offsetHeight || rect.height );
			layer.style.setProperty( PROP_X, x.toFixed( 1 ) + 'px' );
			layer.style.setProperty( PROP_Y, y.toFixed( 1 ) + 'px' );
		},
		reset() {},
	} );
	return {
		start() {
			liveFrame = window.requestAnimationFrame( () => {
				liveFrame = null;
				layer.setAttribute( LIVE, '' );
				el.setAttribute( LIVE, '' );
			} );
			tracker.start();
		},
		stop() {
			tracker.stop();
			layer.style.removeProperty( PROP_X );
			layer.style.removeProperty( PROP_Y );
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
