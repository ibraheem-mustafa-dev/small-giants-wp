/**
 * Shared viewport scrim: shows each scrim while its owner is open.
 *
 * includes/helpers-scrim.php::sgs_scrim_render prints every scrim at `wp_footer` with the CSS selector that matches
 * while its owner is open (`data-sgs-scrim-open`, e.g. `.{uid}[open]`, `.{uid}:modal` or
 * `.{uid} [data-sgs-mega-trigger][aria-expanded="true"]`). This script sets `data-sgs-scrim-on` on the scrim while
 * that selector matches, and the scrim's own open rule keys on it.
 *
 * Every owner opens through script (`showModal()`, or a disclosure setting `aria-expanded`). The observer re-checks
 * on any `open` or `aria-expanded` change and on any element added or removed (an owner removed, replaced or moved
 * while open, or a scrim added after load), and its callback runs before the next frame, so the scrim starts its fade
 * in the same frame its owner opens or closes.
 *
 * An owner carrying `.is-closing` counts as closed. The drawer controller (src/shared/nav-interactivity/drawer-control.js::runClose)
 * adds that class when a drawer starts to close and removes `[open]` only after every exit animation has finished, so
 * keying on `[open]` alone starts the scrim's fade after the exit instead of with it, and a long exit leaves the page
 * dimmed under a drawer that is already gone. A second observer re-checks when `is-closing` is added to or removed from
 * an element (it ignores every other class change).
 *
 * A `<dialog>` owner opened over another modal dialog (a pop-up over the menu drawer) is above this layer's reach: both
 * are in the browser's top layer. Such a dialog is marked `data-sgs-scrim-backdrop` with its scrim's id, so it takes the
 * dim on its own `::backdrop` (includes/helpers-scrim.php), and the layer stays off. The mark is decided when the dialog
 * opens and stays until it next opens over a plain page, so its backdrop fades out with it and keeps dimming if the
 * dialog underneath closes first.
 *
 * The scrim does not use CSS `:root:has(<open selector>)`: a `:has()` on the document root makes the browser
 * re-check the whole document on every style pass a script causes.
 *
 * @package SGS\Blocks
 */
( function () {
	'use strict';

	var CLOSING_CLASS = 'is-closing';
	var CLOSING_RE = /(^|\s)is-closing(\s|$)/;

	var BACKDROP_ATTR = 'data-sgs-scrim-backdrop';
	var modals = []; // the modal dialogs open now, in the order they opened.
	var layered = new WeakSet(); // those that opened over another one.

	function isModal( el ) {
		try {
			return el.isConnected && el.matches( ':modal' );
		} catch ( e ) {
			return false; // no :modal support: every dialog keeps the shared layer.
		}
	}

	function trackModals() {
		modals = modals.filter( isModal );
		var open = document.querySelectorAll( 'dialog[open]' );
		for ( var i = 0; i < open.length; i++ ) {
			if ( -1 === modals.indexOf( open[ i ] ) && isModal( open[ i ] ) ) {
				layered[ modals.length ? 'add' : 'delete' ]( open[ i ] );
				modals.push( open[ i ] );
			}
		}
	}

	/**
	 * Whether the shared layer should show for the owner's open selector: an owner is open, not on its way out, and not
	 * a dialog that carries the dim itself. Marks and unmarks those dialogs.
	 */
	function layerWanted( selector, id ) {
		var owners = document.querySelectorAll( selector );
		var wanted = false;
		for ( var i = 0; i < owners.length; i++ ) {
			var owner = owners[ i ];
			if ( owner.classList.contains( CLOSING_CLASS ) ) {
				continue;
			}
			if ( id && layered.has( owner ) && -1 !== modals.indexOf( owner ) ) {
				owner.setAttribute( BACKDROP_ATTR, id );
				continue;
			}
			if ( id && owner.getAttribute( BACKDROP_ATTR ) === id ) {
				owner.removeAttribute( BACKDROP_ATTR );
			}
			wanted = true;
		}
		return wanted;
	}

	function sync() {
		trackModals();
		var scrims = document.querySelectorAll( '.sgs-scrim[data-sgs-scrim-open]' );
		for ( var i = 0; i < scrims.length; i++ ) {
			var scrim = scrims[ i ];
			var on = false;
			try {
				on = layerWanted( scrim.getAttribute( 'data-sgs-scrim-open' ), scrim.getAttribute( 'data-sgs-scrim-id' ) );
			} catch ( e ) {
				on = false; // a selector this browser cannot read (e.g. :modal in an old engine) leaves the scrim hidden.
			}
			if ( on !== scrim.hasAttribute( 'data-sgs-scrim-on' ) ) {
				scrim.toggleAttribute( 'data-sgs-scrim-on', on );
			}
		}
	}

	new MutationObserver( sync ).observe( document.documentElement, {
		subtree: true,
		childList: true,
		attributes: true,
		attributeFilter: [ 'open', 'aria-expanded' ],
	} );
	new MutationObserver( function ( records ) {
		for ( var i = 0; i < records.length; i++ ) {
			var was = CLOSING_RE.test( records[ i ].oldValue || '' );
			if ( was !== records[ i ].target.classList.contains( CLOSING_CLASS ) ) {
				sync();
				return;
			}
		}
	} ).observe( document.documentElement, {
		subtree: true,
		attributes: true,
		attributeFilter: [ 'class' ],
		attributeOldValue: true,
	} );
	sync();
} )();
