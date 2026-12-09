/**
 * Which nav links point at the page the visitor is on.
 *
 * Shared by sgs/nav-bar-menu and sgs/nav-drawer-menu: both mark a mega item
 * as the ancestor of the current page when one of its panel links points at
 * that page. Panel links are container-block links with no
 * `data-sgs-nav-path`, so the anchor's own resolved URL is compared.
 *
 * An in-page link (its `href` attribute is only a fragment, `#modal-size-guide`)
 * names a spot on whatever page it sits on, not a page, so it never marks
 * the current page: its resolved pathname always equals the current one.
 *
 * @package
 */

/**
 * Normalise a path the same way render.php's items do: no trailing slash,
 * '' for the root, so a comparison against `location.pathname` is exact.
 *
 * @param {string} pathname A URL pathname.
 * @return {string} Normalised path.
 */
export function normalisePath( pathname ) {
	return pathname.endsWith( '/' ) && pathname !== '/'
		? pathname.replace( /\/$/, '' )
		: pathname;
}

/**
 * True when a panel link points at the current page.
 *
 * @param {HTMLAnchorElement} anchor  A link inside a mega panel.
 * @param {string}            current The normalised current pathname.
 * @return {boolean} Whether the link names the current page.
 */
export function panelLinkIsCurrent( anchor, current ) {
	if ( ( anchor.getAttribute( 'href' ) || '' ).trim().startsWith( '#' ) ) {
		return false;
	}
	if ( anchor.origin !== window.location.origin ) {
		return false;
	}
	const path = normalisePath( anchor.pathname );
	return path !== '' && path === current;
}

/**
 * True when a top-level item of the menu is itself the current page: the page
 * is that item's, so no other item's panel marks it as an ancestor (a Help
 * panel linking to the lenses page leaves Help at rest there, where the
 * Lenses item is current). Checked across the document, as a menu drawn in
 * two halves is two blocks.
 *
 * @param {string} current  The normalised current pathname.
 * @param {string} selector The menu's top-level links that carry `data-sgs-nav-path`.
 * @return {boolean} Whether a top-level item names the current page.
 */
export function topItemIsCurrent( current, selector ) {
	return Array.from( document.querySelectorAll( selector ) ).some(
		( link ) => {
			const path = normalisePath( link.dataset.sgsNavPath || '' );
			return path !== '' && path === current;
		}
	);
}
