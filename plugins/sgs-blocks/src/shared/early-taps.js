/**
 * Keep a tap made before the page's scripts have arrived, and give it to the control once they have.
 *
 * Printed inline in the `<head>` by includes/early-taps.php, so it listens before any control is painted. A module
 * script runs only after the whole page has arrived, seconds after a button is painted on a slow phone; a tap in that
 * window is otherwise thrown away.
 *
 * Held: a button that submits no form, a `role="button"` element, a `data-sgs-modal-open` element, and a `#…` link
 * that opens a pop-up (or whose target is not in the document yet). Each does nothing, or the wrong thing, without its
 * script. Left alone: links, form submits and popover buttons, which the browser works itself, and drawer openers and
 * closes, which the inline drawer controller (shared/drawer-early.js) already answers.
 *
 * The last tap held is replayed once: every module script has run by `DOMContentLoaded`, and the idle callback after
 * it lets the Interactivity API finish wiring the blocks it hydrates from then on.
 *
 * @package SGS\Blocks
 */

( () => {
	const CONTROL =
		'button,[role="button"],a[href^="#"],[data-sgs-modal-open]';
	const WORKS_ALREADY =
		'[data-sgs-drawer-toggle],[data-sgs-nav-close],[popovertarget],[commandfor]';
	let tapped = null;

	const needsScript = ( control ) => {
		if ( control.closest( WORKS_ALREADY ) ) {
			return false;
		}
		if ( control.matches( '[data-sgs-modal-open]' ) ) {
			return true;
		}
		if ( control.matches( 'a[href]' ) ) {
			const href = control.getAttribute( 'href' );
			if ( href.length < 2 || href[ 0 ] !== '#' ) {
				return false;
			}
			const target = document.getElementById( href.slice( 1 ) );
			return (
				! target || target.matches( '.sgs-modal,.sgs-modal__dialog' )
			);
		}
		// A button inside a form submits or resets it natively unless it is a plain button.
		return ! control.form || control.type === 'button';
	};

	const hold = ( event ) => {
		const control = event.target.closest?.( CONTROL );
		if ( control && needsScript( control ) ) {
			event.preventDefault();
			event.stopImmediatePropagation();
			tapped = control;
		}
	};

	const replay = () => {
		window.removeEventListener( 'click', hold, true );
		if ( tapped?.isConnected ) {
			tapped.click();
		}
	};

	window.addEventListener( 'click', hold, true );
	document.addEventListener( 'DOMContentLoaded', () => {
		if ( window.requestIdleCallback ) {
			window.requestIdleCallback( replay, { timeout: 3000 } );
		} else {
			window.setTimeout( replay, 200 );
		}
	} );
} )();
