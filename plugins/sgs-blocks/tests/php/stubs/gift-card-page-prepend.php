<?php
/**
 * Test scaffolding: a single-product page for product 7, whose type is SGS_PAGE_PRODUCT_TYPE, so sgs/gift-order's render.php
 * can be asked what it prints there. The gift card product type class answers as the real one does
 * (includes/gift-card/class-gift-card-product-type.php::is_gift_card). Loaded with `php -d auto_prepend_file=...`. Nothing
 * here is shipped.
 *
 * @package SGS\Blocks\Tests
 */

// phpcs:disable

namespace SGS\Blocks\Gift_Card {
	class Gift_Card_Product_Type {
		public static function is_gift_card( $product ): bool {
			return 7 === $product && 'sgs_gift_card' === getenv( 'SGS_PAGE_PRODUCT_TYPE' );
		}
	}
}

namespace {
	require __DIR__ . '/gift-order-render-prepend.php';

	function is_product() {
		return true;
	}

	function get_queried_object_id() {
		return 7;
	}

	function checked( $checked, $current = true, $display = true ) {
		return (string) $checked === (string) $current ? " checked='checked'" : '';
	}

	function esc_textarea( $text ) {
		return htmlspecialchars( (string) $text, ENT_QUOTES, 'UTF-8' );
	}
}
