/**
 * R216: the checkout page with a basket (WooCommerce redirects an empty basket to /cart/, so the cart-less read of /checkout/ never
 * shows this page) is laid out by the `checkout` template part, whose header is a plain container-built <header> that does not
 * stick, and has no `sgs/site-header` block. view.js publishes `--sgs-header-height` only for `header.sgs-site-header`, so the
 * theme's static `:root { --sgs-header-height: 80px }` (utilities.css) stays, and the summary column's
 * `top: calc(var(--sgs-header-height, 0px) + 24px)` (woocommerce.css, `.wc-block-checkout__sidebar.is-sticky`) resolves to 104px
 * where the draft pins at 24px. A header that is not pinned must publish an explicit 0px (the CSS fallback only fires while the
 * property is undefined, so the zero has to be written), and the checkout summary inside the page's <main> must not be mistaken
 * for the banner.
 *
 * Fails on origin/main: the property is never written on this page ('' is read back). Passes once a page with no site-header
 * publishes its banner header (the container-built <header> that sits outside main/article/section/aside/dialog).
 */
function bootCheckout( headerPosition ) {
	jest.resetModules();
	document.documentElement.removeAttribute( 'style' );
	// The shape live on the Mama's clone (http://localhost:8141/checkout/ with a basket): the template part's wrapper div holds the
	// container header, then <main> holds the Checkout block's sidebar.
	document.body.innerHTML =
		'<div class="wp-site-blocks">' +
		'<div class="cr-ref-template-checkout-10 wp-block-template-part"><header id="top" class="sgs-container sgs-on-light wp-block-sgs-container"><p>Logo</p></header></div>' +
		'<main class="sgs-container"><div class="wc-block-checkout__main"></div><div class="wc-block-components-sidebar wc-block-checkout__sidebar is-sticky"></div></main>' +
		'</div>';
	window.matchMedia = () => ( { matches: false, addEventListener() {}, removeEventListener() {} } );
	const top = document.querySelector( '#top' );
	top.style.position = headerPosition;
	if ( 'sticky' === headerPosition ) {
		top.style.top = '0px';
	}
	top.getBoundingClientRect = () => ( { height: 74, top: 0, bottom: 74, left: 0, right: 0, width: 0 } );
	global.ResizeObserver = undefined;
	// eslint-disable-next-line global-require
	require( '../../src/header-behaviours/view.js' );
	return document.documentElement.style.getPropertyValue( '--sgs-header-height' );
}

test( 'checkout with a basket: a container header that does not stick publishes an explicit 0px, so the summary column pins at its own 24px gap', () => {
	expect( bootCheckout( 'relative' ) ).toBe( '0px' );
} );

test( 'a container header that does stick publishes its own height (also unwritten on main; the fix covers both)', () => {
	expect( bootCheckout( 'sticky' ) ).toBe( '74px' );
} );
