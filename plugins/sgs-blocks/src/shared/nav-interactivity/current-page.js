/**
 * Which nav links point at the page the visitor is on.
 *
 * Shared by sgs/nav-bar-menu and sgs/nav-drawer-menu: both mark a mega item
 * as the ancestor of the current page when one of its panel links points at
 * that page. Panel links are container-block links with no
 * `data-sgs-nav-path`, so the anchor's own resolved URL is compared.
 *
 * A link whose own `href` carries a query (`/product/zookies/?sub=1`) is
 * current only when the page carries each of those parameters with the same
 * value; a link with no query of its own ignores the page's query, so a
 * tracking parameter (`?utm_source=x`) never breaks a highlight. Where several links of a menu name the page, the ones that
 * match the most of its query are current: on `/product/zookies/?sub=1` the `?sub=1` link, not the plain product link beside it.
 *
 * A menu with "Mark the page's own item" on also takes the page's own choice (`data-sgs-nav-current-key` on its root, the
 * identifier of the item the page belongs to, set in the page's meta `sgs_nav_current_item`; each top-level link carries its own
 * as `data-sgs-nav-key`). Three rules, first match first: a link whose own query the page carries is current (`?sub=1` style items
 * keep their marks); else the page's chosen item is, or, where links inside that item name the page, those links; else the links that
 * name the page by its address. So a product page that says it belongs to Shop marks Shop, not a row that links to the product.
 * Computed here, on the page's own URL.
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
 * True when every query parameter in the link's own `href` is on the current
 * page with the same value. A link with no query of its own always matches.
 *
 * @param {HTMLAnchorElement} anchor A link with a resolved `search`.
 * @return {boolean} Whether the page carries the link's own query.
 */
export function ownQueryMatches( anchor ) {
	const own = new URLSearchParams( anchor.search );
	const page = new URLSearchParams( window.location.search );
	return Array.from( own ).every( ( [ key, value ] ) =>
		page.getAll( key ).includes( value )
	);
}

/**
 * True when a menu link that carries `data-sgs-nav-path` is the current page:
 * its path equals the current one and its own query (if any) matches.
 *
 * @param {HTMLAnchorElement} link    A link with `data-sgs-nav-path`.
 * @param {string}            current The normalised current pathname.
 * @return {boolean} Whether the link names the current page.
 */
export function navLinkIsCurrent( link, current ) {
	const path = normalisePath( link.dataset.sgsNavPath || '' );
	return path !== '' && path === current && ownQueryMatches( link );
}

/**
 * Of the links that name the page, the ones whose own address says the most about it (the most query parameters of their own).
 *
 * @param {HTMLAnchorElement[]} links Links that name the current page.
 * @return {HTMLAnchorElement[]} The most exact of them; links that say equally much all stay.
 */
export function mostExact( links ) {
	const count = ( link ) =>
		Array.from( new URLSearchParams( link.search ) ).length;
	const most = Math.max( 0, ...links.map( count ) );
	return links.filter( ( link ) => count( link ) === most );
}

/**
 * Mark the current-page links of one menu root (the three rules at the top of this file) with aria-current="page". Every other
 * link in `selector` loses the mark. The rules read every menu of this kind on the page, as a menu drawn in two halves is two blocks.
 *
 * @param {HTMLElement} root     The menu root.
 * @param {string}      selector The menu's links that carry `data-sgs-nav-path` (top level and sublinks).
 * @return {boolean} Whether the page belongs to an item it chose itself.
 */
export function markCurrentLinks( root, selector ) {
	const current = normalisePath( window.location.pathname );
	const key = root.dataset.sgsNavCurrentKey || '';
	const links = Array.from( root.querySelectorAll( selector ) );
	const names = ( link ) => navLinkIsCurrent( link, current );
	const all = key ? Array.from( document.querySelectorAll( selector ) ) : [];
	const chosen = all.some( ( link ) => link.search && names( link ) )
		? []
		: all.filter( ( link ) => link.dataset.sgsNavKey === key );
	const inChosen = ( link ) =>
		chosen.some( ( item ) => item.closest( 'li' )?.contains( link ) );
	const inside = links.filter(
		( link ) => names( link ) && inChosen( link )
	);
	let marked = mostExact( links.filter( names ) );
	if ( chosen.length > 0 ) {
		marked = inside.length > 0 ? mostExact( inside ) : chosen;
	}
	links.forEach( ( link ) => {
		if ( marked.includes( link ) ) {
			link.setAttribute( 'aria-current', 'page' );
		} else {
			link.removeAttribute( 'aria-current' );
		}
	} );
	return chosen.length > 0;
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
	return path !== '' && path === current && ownQueryMatches( anchor );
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
	return Array.from( document.querySelectorAll( selector ) ).some( ( link ) =>
		navLinkIsCurrent( link, current )
	);
}
