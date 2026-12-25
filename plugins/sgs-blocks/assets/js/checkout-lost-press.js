/**
 * Checkout "that press did not go through" message.
 *
 * WooCommerce disables the place order button while it recalculates, and pressing the button straight from an address
 * box is what starts the recalculation: the button is disabled between the press and the release, so no click follows
 * and nothing tells the shopper. This script notices a press on the button that was followed by the button being
 * disabled and by no click, and says so in a polite status line under the button once the button is ready again. It
 * only ever shows words: it never presses the button, submits a form or sends a request.
 */
( function () {
	'use strict';

	var BUTTON = '.wc-block-components-checkout-place-order-button';
	var ROW = '.wc-block-checkout__actions_row';
	var STATUS_CLASS = 'sgs-lost-press__status';
	// How long after the button is ready again a click may still arrive.
	var SETTLE_MS = 400;
	var text = ( window.sgsLostPress && window.sgsLostPress.text ) || 'The total was still updating, so nothing was sent. Please press the pay button again.';

	var press = null;
	var observer = null;

	function buttonAt( target ) {
		return target && target.closest ? target.closest( BUTTON ) : null;
	}

	function isDisabled( button ) {
		return button.disabled || 'true' === button.getAttribute( 'aria-disabled' );
	}

	// The live region is made empty when the press starts, so a screen reader is already listening when words arrive.
	function region( button ) {
		var row = button.closest( ROW ) || button;
		var found = row.parentNode.querySelector( '.' + STATUS_CLASS );
		if ( ! found ) {
			found = document.createElement( 'p' );
			found.className = STATUS_CLASS;
			found.setAttribute( 'role', 'status' );
			row.parentNode.insertBefore( found, row.nextSibling );
		}
		return found;
	}

	function clear() {
		var found = document.querySelector( '.' + STATUS_CLASS );
		if ( found ) {
			found.textContent = '';
		}
	}

	function disarm() {
		if ( press ) {
			window.clearTimeout( press.timer );
			press = null;
		}
		if ( observer ) {
			observer.disconnect();
			observer = null;
		}
	}

	function check() {
		if ( ! press ) {
			return;
		}
		var button = document.querySelector( BUTTON );
		if ( ! button ) {
			disarm();
			return;
		}
		window.clearTimeout( press.timer );
		if ( isDisabled( button ) ) {
			press.blocked = true;
		} else if ( press.blocked ) {
			press.timer = window.setTimeout( function () {
				disarm();
				region( button ).textContent = text;
			}, SETTLE_MS );
		}
	}

	function arm( button ) {
		disarm();
		clear();
		region( button );
		press = { blocked: false, timer: 0 };
		observer = new window.MutationObserver( check );
		observer.observe( document.body, { subtree: true, childList: true, attributes: true, attributeFilter: [ 'disabled', 'aria-disabled' ] } );
		check();
	}

	window.addEventListener( 'pointerdown', function ( event ) {
		var button = buttonAt( event.target );
		if ( button && 0 === event.button ) {
			arm( button );
		}
	}, true );

	window.addEventListener( 'keydown', function ( event ) {
		var button = buttonAt( event.target );
		if ( button && ! event.repeat && ( ' ' === event.key || 'Enter' === event.key ) ) {
			arm( button );
		}
	}, true );

	// A press dragged off a button that is still enabled is the shopper changing their mind. A release elsewhere while
	// the button is disabled is not: a disabled button lets the release fall through to what is behind it.
	window.addEventListener( 'pointerup', function ( event ) {
		if ( press && ! press.blocked && ! buttonAt( event.target ) ) {
			disarm();
		}
	}, true );

	// The browser takes the pointer over for a scroll or a gesture: that was not a press.
	window.addEventListener( 'pointercancel', disarm, true );

	window.addEventListener( 'click', function ( event ) {
		if ( buttonAt( event.target ) ) {
			disarm();
			clear();
		}
	}, true );
}() );
