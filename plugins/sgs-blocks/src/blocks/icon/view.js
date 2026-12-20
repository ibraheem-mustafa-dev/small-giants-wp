/**
 * SGS Icon (sgs/icon) frontend script.
 *
 * ONE responsibility: set `aria-current="page"` on an icon's link when its own path (`data-sgs-nav-path`, printed only for an
 * icon with a current-page look: `backgroundColourCurrent`) names the page being viewed, so the shape can paint that look.
 * Done in the browser because a cached page is one document for every visitor (the nav menus and sgs/icon-list do the same).
 * Without the script the link is a plain link and the icon keeps its resting look.
 *
 * @package SGS\Blocks
 */

import {
	normalisePath,
	navLinkIsCurrent,
} from '../../shared/nav-interactivity/current-page';

/**
 * Mark the icon links of the page that name it.
 */
function markCurrentIcons() {
	const current = normalisePath( window.location.pathname );
	document
		.querySelectorAll( '.sgs-icon__link[data-sgs-nav-path]' )
		.forEach( ( link ) => {
			if ( navLinkIsCurrent( link, current ) ) {
				link.setAttribute( 'aria-current', 'page' );
			} else {
				link.removeAttribute( 'aria-current' );
			}
		} );
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', markCurrentIcons );
} else {
	markCurrentIcons();
}
