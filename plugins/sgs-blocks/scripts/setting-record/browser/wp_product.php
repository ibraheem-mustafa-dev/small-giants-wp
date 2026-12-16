<?php
// A plain simple product for a basket (capture_host.py): wp eval-file wp_product.php. Made once on a scratch copy, found again by its
// SKU; prints its id. The scratch copy's own products take choices (a flavour picker) a basket made through the Store API cannot give.
$id = wc_get_product_id_by_sku( 'r257-host' );
if ( ! $id ) {
	$product = new WC_Product_Simple();
	$product->set_name( 'Capture product' );
	$product->set_sku( 'r257-host' );
	$product->set_regular_price( '12.00' );
	$product->set_status( 'publish' );
	$product->set_catalog_visibility( 'hidden' );
	$id = $product->save();
}
echo $id, "\n";
