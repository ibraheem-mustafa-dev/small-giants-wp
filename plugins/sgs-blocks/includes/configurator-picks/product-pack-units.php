<?php
/**
 * "Pieces in this product" on the product's Attributes tab (`_sgs_product_pack_units`).
 *
 * A product with no pack-size option (a gift box of 12, a taster of 3) holds a set number of pieces. This number lets
 * a pick group set to share the pack split it ("6 Fudge · 6 Cranberries") on the product page, the basket line and the
 * order email (Configurator_Groups::pack()). A product with a pack-size option reads its pack numbers from that option
 * instead, and this field is ignored. WooCommerce verifies the product nonce before the save hook fires.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

/** Most pieces the field accepts. */
const SGS_PRODUCT_PACK_UNITS_MAX = 999;

/**
 * Print the field under the product's attribute rows.
 */
function sgs_render_product_pack_units_field(): void {
	global $post;
	$product_id = isset( $post->ID ) ? (int) $post->ID : 0;
	if ( $product_id <= 0 ) {
		return;
	}
	$value = absint( get_post_meta( $product_id, Configurator_Groups::PRODUCT_PACK_UNITS_META, true ) );
	echo '<div class="options_group sgs-product-pack-units">';
	echo '<p class="form-field">';
	echo '<label for="sgs_product_pack_units">' . esc_html__( 'Pieces in this product', 'sgs-blocks' ) . '</label>';
	echo '<input type="number" min="0" max="' . esc_attr( (string) SGS_PRODUCT_PACK_UNITS_MAX ) . '" step="1" class="short" id="sgs_product_pack_units" name="sgs_product_pack_units" value="' . esc_attr( $value > 0 ? (string) $value : '' ) . '" />';
	echo '<span class="description">' . esc_html__( "For a product with no pack-size option, such as a gift box of 12: how many it holds. Options a shopper picks with 'Share the pack between these' set are split across this number. Leave blank when the product has a pack-size option.", 'sgs-blocks' ) . '</span>';
	echo '</p>';
	echo '</div>';
}
add_action( 'woocommerce_product_options_attributes', __NAMESPACE__ . '\\sgs_render_product_pack_units_field' );

/**
 * Save the field with the product.
 *
 * @param \WC_Product $product The product being saved.
 */
function sgs_save_product_pack_units_field( $product ): void {
	if ( ! $product instanceof \WC_Product || ! current_user_can( 'edit_product', $product->get_id() ) ) { // phpcs:ignore WordPress.WP.Capabilities.Unknown -- WooCommerce meta capability.
		return;
	}
	// phpcs:ignore WordPress.Security.NonceVerification.Missing -- WooCommerce verifies the product nonce before this hook.
	if ( ! isset( $_POST['sgs_product_pack_units'] ) ) {
		return; // A save that did not come from the product screen (quick edit, REST, import) leaves the number alone.
	}
	// phpcs:ignore WordPress.Security.NonceVerification.Missing, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- nonce as above; cast to an int and clamped on the next line.
	$posted = wp_unslash( $_POST['sgs_product_pack_units'] );
	// A negative or non-numeric value clears the count; it never becomes a positive one.
	$units = is_scalar( $posted ) ? max( 0, min( SGS_PRODUCT_PACK_UNITS_MAX, (int) $posted ) ) : 0;
	if ( $units > 0 ) {
		$product->update_meta_data( Configurator_Groups::PRODUCT_PACK_UNITS_META, $units );
	} else {
		$product->delete_meta_data( Configurator_Groups::PRODUCT_PACK_UNITS_META );
	}
}
add_action( 'woocommerce_admin_process_product_object', __NAMESPACE__ . '\\sgs_save_product_pack_units_field', 20 );
