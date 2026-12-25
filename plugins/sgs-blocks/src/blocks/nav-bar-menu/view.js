/**
 * SGS Nav Bar Menu (sgs/nav-bar-menu) — frontend interactivity.
 *
 * Serves the BAR only. Three responsibilities:
 *  1. Register the shared `store('sgs/nav')` (importing it is what registers
 *     it — see the module doc-block in shared/nav-interactivity/store.js).
 *     The burger's click is
 *     the inline drawer controller's (drawer-control.js); the store keeps its bound state in step.
 *  2. Register the separate `store('sgs/mega')` (importing it is what
 *     registers it — see the module doc-block in
 *     shared/nav-interactivity/mega-disclosure.js). This is what makes a
 *     desktop mega-menu item's disclosure trigger/panel — hover-intent open,
 *     click/tap toggle, keyboard, single-open — work (U9).
 *  3. Compute `aria-current="page"` CLIENT-SIDE at mount, comparing
 *     `location.pathname` against each link's `data-sgs-nav-path` (set by
 *     render.php). This canNOT be done server-side: the stack sits behind
 *     LiteSpeed page cache, so a server-baked aria-current would serve a
 *     stale page's answer to every cached visitor (FR-36-10/-11).
 *
 * Every link is already a real, crawlable server-rendered <a href> — this is
 * progressive enhancement only; with zero JS the bar still works, it just
 * has no "you are here" indicator and the burger/mega-disclosure has no
 * handler.
 *
 * A 4th responsibility: reset the two opt-in motion effects (sliding
 * indicator, magnet label) on a back/forward-cache RESTORE. The bfcache
 * replays the page's JS state exactly as it was frozen — a user who hovered
 * an item, navigated away, then pressed Back would otherwise see the
 * indicator pill still parked mid-transition with no live cursor anywhere
 * near it (verified: web.dev bfcache docs; Hyvä/Magento's documented bfcache
 * breakage). `pageshow` with `event.persisted === true` is the signal.
 *
 * ⚠ The top-level root selector is `.wp-block-sgs-nav-bar-menu` — WordPress
 * derives that class from THIS block's own name (`sgs/nav-bar-menu`), not
 * from the shared `.sgs-nav-bar-menu` BEM root used for internal elements (see
 * render.php's own note on `$nav_root_classes`). The in-drawer drill-down
 * effect (`initDrillDown`) belongs to the separate `sgs/nav-drawer-menu`
 * block; this block never emits `data-sgs-nav-submenu-model`.
 *
 * @package
 */

// eslint-disable-next-line import/no-unresolved -- a webpack external: the script module `@sgs/nav-store` (one copy per page).
import '@sgs/nav-store';
import '../../shared/nav-interactivity/mega-disclosure';
import {
	normalisePath,
	panelLinkIsCurrent,
	topItemIsCurrent,
	markCurrentLinks,
} from '../../shared/nav-interactivity/current-page';
import { initNavIndicator } from '../../shared/effects/nav-indicator';
import { initLabelMagnet } from '../../shared/effects/label-magnet';
import { itemCarets } from './magnet-followers';
import initPanelMotionState from './panel-motion-state';
import initBurgerMotionState from './burger-motion-state';

/**
 * Mark the current-page link (if any) inside one `.sgs-nav-bar-menu` bar.
 *
 * @param {HTMLElement} root The `.wp-block-sgs-nav-bar-menu` root.
 */
function markCurrentPage( root ) {
	const current = normalisePath( window.location.pathname );
	// Sublinks are included deliberately — a visitor
	// sitting on a dropdown child's URL still gets it highlighted.
	// With "Mark the page's own item" on, the page's own choice (the root's data-sgs-nav-current-key) marks its item
	// ahead of a link that only names the page's address (markCurrentLinks holds the order).
	const keyed = markCurrentLinks(
		root,
		'.sgs-nav-bar-menu__link[data-sgs-nav-path], .sgs-nav-bar-menu__sublink[data-sgs-nav-path]'
	);

	// A mega item is an ancestor of the current page when one of its panel
	// links points at it: the panel links are container-block links that carry
	// no `data-sgs-nav-path`, so their resolved pathname is compared instead.
	// The item root takes the same `data-sgs-nav-has-current` flag
	// mega-disclosure.js sets for a reparented panel, and the ancestor rule in
	// includes/nav-menu-css.php paints the top-level link from it.
	// A page that is itself a top-level item is that item's, never another item's panel's.
	const ownItem =
		keyed ||
		topItemIsCurrent(
			current,
			'.sgs-nav-bar-menu__link[data-sgs-nav-path]'
		);
	root.querySelectorAll( '.sgs-nav-bar-menu__mega' ).forEach( ( mega ) => {
		const hasCurrent =
			! ownItem &&
			Array.from(
				mega.querySelectorAll( '[data-sgs-mega-panel] a[href]' )
			).some( ( anchor ) => panelLinkIsCurrent( anchor, current ) );
		mega.toggleAttribute( 'data-sgs-nav-has-current', hasCurrent );
	} );
}

// Cleanup functions for every currently-active opt-in effect instance
// (sliding indicator / magnet label), across every sgs/nav-bar-menu on the page —
// torn down and re-created wholesale on a bfcache restore (see below).
let activeCleanups = [];

/**
 * Wire the opt-in motion effects (Mega-Menu Build Spec §6 rows 2 & 4) for
 * one `.sgs-nav-bar-menu__bar`, keyed on the data-attribute flags render.php
 * emits only when an operator has switched the effect on.
 *
 * @param {HTMLElement} root The `.wp-block-sgs-nav-bar-menu` root.
 */
function initBarEffects( root ) {
	const bar = root.querySelector( '.sgs-nav-bar-menu__bar' );
	if ( ! bar ) {
		return;
	}

	if ( bar.hasAttribute( 'data-sgs-nav-indicator' ) ) {
		activeCleanups.push( initNavIndicator( bar ) );
	}

	if ( bar.hasAttribute( 'data-magnet' ) ) {
		// M-10 (§4.8) — `data-magnet-strength` rides only when the operator has
		// set `itemMagnetStrength` (render.php). Absent: magnet.js's own factor
		// 0.15 and 8px cap. Present: the operator's own factor, with the cap
		// LIFTED (`maxPull: Infinity`) — the pointer only ever engages while
		// inside the item's own box, so the pull is naturally bounded by the
		// item's own geometry, not an invented cap.
		// The magnet is bound to the item's catch area with `engage: 'over'`: the
		// link's whole padded box, or, in a split item (a link beside its own
		// chevron button), the row holding both, so the pointer over the chevron
		// pulls the label too. It moves the label with the item's own caret
		// (`followers`): only the hovered item's label and caret move, only while
		// the pointer is over that item.
		const strengthAttr = bar.getAttribute( 'data-magnet-strength' );
		const strength =
			null !== strengthAttr ? parseFloat( strengthAttr ) : NaN;
		const magnetOpts = Number.isFinite( strength )
			? { factor: strength, maxPull: Infinity }
			: {};

		bar.querySelectorAll( '.sgs-nav-bar-menu__magnet-target' ).forEach(
			( label ) => {
				const link =
					label.closest( '.sgs-nav-bar-menu__link' ) || label;
				const row = link.parentElement;
				const catchArea =
					row &&
					row !== bar &&
					row.querySelector( ':scope > .sgs-nav-bar-menu__subtoggle' )
						? row
						: link;
				activeCleanups.push(
					initLabelMagnet( catchArea, {
						...magnetOpts,
						engage: 'over',
						target: label,
						followers: itemCarets( label ),
					} )
				);
			}
		);
	}
}

/**
 * Initialise every sgs/nav-bar-menu instance on the page.
 */
function init() {
	document
		.querySelectorAll( '.wp-block-sgs-nav-bar-menu' )
		.forEach( ( root ) => {
			markCurrentPage( root );
			initBarEffects( root );
		} );
	// A bar on the Entrance model: each dropdown and mega panel publishes its
	// trigger's state as the `open` motion state (Spec 38A FR-38A-51). See
	// panel-motion-state.js.
	initPanelMotionState();
	// A burger that holds an Entrance layer publishes `menu-open` (Spec 38A FR-38A-53). See burger-motion-state.js.
	initBurgerMotionState();
}

/**
 * Tear down every currently-active effect instance (listeners + any
 * DOM the effect created, e.g. the indicator pill).
 */
function teardownEffects() {
	activeCleanups.forEach( ( cleanup ) => cleanup() );
	activeCleanups = [];
}

if ( document.readyState === 'loading' ) {
	document.addEventListener( 'DOMContentLoaded', init );
} else {
	init();
}

// bfcache restore: replay is exact, including any mid-transition motion
// state, so tear everything down and re-initialise from a clean slate —
// this also re-runs markCurrentPage, which is cheap and keeps the
// current-page indicator correct if the restore is a different history
// entry than the one that was frozen.
window.addEventListener( 'pageshow', ( event ) => {
	if ( event.persisted ) {
		teardownEffects();
		init();
	}
} );
