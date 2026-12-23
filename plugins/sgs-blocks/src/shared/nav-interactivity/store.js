/**
 * SGS Navigation — the `store('sgs/nav')` Interactivity store.
 *
 * Open, close, scroll lock, focus and every close control live in the drawer controller
 * (`drawer-control.js`, printed inline as `window.sgsDrawer`), which works before this module arrives. The store is its
 * face to the Interactivity runtime:
 *
 *   state.isOpen          — whether the caller's drawer is open (keyed by the context's `drawerRef`, so every opener
 *                           of one drawer agrees). The burger binds `data-wp-bind--aria-expanded="state.isOpen"` and
 *                           its rolling label reads it.
 *   actions.openDrawer / closeDrawer / toggleDrawer — for a `data-wp-on--click` opener (the product search overlay);
 *                           an opener carrying `data-sgs-drawer-toggle` needs no directive.
 *   callbacks.pruneDanglingAriaControls
 *
 * Context (`data-wp-context` on the wrapper that contains the opener): `{ "drawerRef": "<dialog id>" }`.
 *
 * Importing this module REGISTERS the store; the Interactivity runtime dedupes by the `sgs/nav` namespace.
 *
 * Progressive enhancement only: every menu link is server-rendered and crawlable with no script (FR-36-7).
 *
 * @package SGS\Blocks
 */

import { store, getContext, getElement } from '@wordpress/interactivity';
import { initDetachChips } from './detach-chip';

/**
 * The context's drawer element, or null on a dangling drawerRef.
 *
 * @param {Object} ctx The Interactivity context.
 * @return {HTMLElement|null} The drawer.
 */
const resolveDrawer = ( ctx ) =>
	ctx?.drawerRef ? document.getElementById( ctx.drawerRef ) : null;

/* ==========================================================================
 * Store registration — the public `store('sgs/nav')` surface.
 * ========================================================================== */

const { state } = store( 'sgs/nav', {
	state: {
		/**
		 * Open state per drawer id, mirrored from the drawer controller: a drawer
		 * opened before this module arrived is already in it.
		 */
		openByRef: window.sgsDrawer?.openRefs() ?? {},
		/**
		 * Reactive open flag for the caller's drawer, so
		 * `data-wp-bind--aria-expanded="state.isOpen"` on every opener of the
		 * same drawer agrees, while two navs with different drawers never
		 * cross-bind.
		 *
		 * @return {boolean} Whether this opener's drawer is open.
		 */
		get isOpen() {
			return !! state.openByRef[ getContext().drawerRef ];
		},
	},
	callbacks: {
		/**
		 * Drop a dangling `aria-controls` from the burger.
		 *
		 * Measured live on /poc-drawer-multi-instance/: three burgers carried
		 * the DEFAULT `aria-controls="sgs-nav-drawer"` while the drawers on that
		 * page had explicit refs, so `getElementById()` returned null for all
		 * three — a promise to assistive tech that resolves to nothing.
		 *
		 * Removing it is the honest repair rather than a loss of function: the
		 * drawer needs JS to open at all, so a burger on a JS-off page is inert
		 * regardless, and this callback only ever runs with JS on. A burger
		 * whose drawer DOES resolve is left completely untouched — the working
		 * pairing is the thing being protected.
		 *
		 * Deliberately NOT fixed by deriving a uid-based `drawerRef` default:
		 * the burger and the drawer render in unpredictable order, are not
		 * parent/child, and share no handle, so two independent derivations
		 * would produce two DIFFERENT strings and break the pairing that
		 * currently works.
		 */
		pruneDanglingAriaControls() {
			const ctx = getContext();
			if ( resolveDrawer( ctx ) ) {
				return;
			}
			const { ref } = getElement();
			if ( ! ref ) {
				return;
			}
			const burger = ref.matches( '[aria-controls]' )
				? ref
				: ref.querySelector( '[aria-controls]' );
			if ( burger ) {
				burger.removeAttribute( 'aria-controls' );
			}
		},
	},
	actions: {
		openDrawer() {
			window.sgsDrawer?.open( getElement().ref, getContext().drawerRef );
		},
		closeDrawer() {
			window.sgsDrawer?.close( getContext().drawerRef );
		},
		toggleDrawer() {
			window.sgsDrawer?.toggle(
				getElement().ref,
				getContext().drawerRef
			);
		},
	},
} );

// The object is replaced, not mutated, so the change is reactive for a drawer id seen for the first time.
document.addEventListener( 'sgs-drawer-change', ( { detail } ) => {
	state.openByRef = { ...state.openByRef, [ detail.ref ]: detail.open };
} );

// Wave 3C U-14 (M-08): the detaching chips printed on wp_footer. A module
// script runs after the document is parsed, so the chips are in the DOM.
initDetachChips();
