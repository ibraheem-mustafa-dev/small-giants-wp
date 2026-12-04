/**
 * SGS Filter Switch — frontend behaviour (viewScriptModule, vanilla ES module).
 *
 * The switch is printed by the server (render.php), so it is in place from the first frame. This script only turns a
 * change of the switch into the shop's filter request: it sets (or removes) the switch's query parameter, the same one
 * WooCommerce's own attribute and tag filters use (`filter_<attribute>` or `tags`), and navigates, the same round trip a
 * WooCommerce filter chip takes, so the server-side filtering the product collection already applies picks it up.
 *
 * One delegated listener on the document: the shop's filter drawer moves its content into a dialog when it enhances,
 * so a listener bound to the switch itself could be left behind.
 *
 * No jQuery. No external dependencies.
 *
 * @package SGS\Blocks
 */

const INPUT_SELECTOR = '.sgs-shop-filters__bool-filter-input';

document.addEventListener( 'change', ( event ) => {
	const input = event.target;
	if ( ! ( input instanceof HTMLInputElement ) || ! input.matches( INPUT_SELECTOR ) ) {
		return;
	}
	const root = input.closest( '[data-sgs-filter-switch]' );
	const param = root?.dataset.sgsFilterSwitchParam;
	const term = root?.dataset.sgsFilterSwitchTerm;
	if ( ! param || ! term ) {
		return;
	}

	input.setAttribute( 'aria-checked', input.checked ? 'true' : 'false' );
	const url = new URL( window.location.href );
	if ( input.checked ) {
		url.searchParams.set( param, term );
	} else {
		url.searchParams.delete( param );
	}
	window.location.assign( url.toString() );
} );
