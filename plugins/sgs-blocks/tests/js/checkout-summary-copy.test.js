/**
 * The theme hides the checkout's collapsed order summary only while WooCommerce stacks the checkout (its block under 700px wide, where
 * the full summary repeats above the place order button). From 700px the sidebar holds the only summary WooCommerce draws, so hiding it
 * there leaves the checkout with none.
 */
const fs = require( 'fs' );
const path = require( 'path' );

const css = fs.readFileSync( path.resolve( __dirname, '../../../../theme/sgs-theme/assets/css/woocommerce.css' ), 'utf8' );

describe( 'the checkout order summary copy', () => {
	const rule = /@container \(max-width: (\d+)px\) \{\s*\.wc-block-checkout__sidebar \.wp-block-woocommerce-checkout-order-summary-block:not\(\.checkout-order-summary-block-fill-wrapper\) \{\s*display: none;/g;
	const widths = [ ...css.matchAll( rule ) ].map( ( m ) => Number( m[ 1 ] ) );

	test( 'MUST FAIL: the sidebar summary is hidden only below WooCommerce\'s own 700px container break', () => {
		expect( widths ).toEqual( [ 699 ] );
	} );
	test( 'nothing else hides the sidebar summary', () => {
		expect( css.match( /wc-block-checkout__sidebar \.wp-block-woocommerce-checkout-order-summary-block/g ) ).toHaveLength( 1 );
	} );
} );
