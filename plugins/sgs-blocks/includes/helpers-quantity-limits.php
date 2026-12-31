<?php
/**
 * How many of one product a shopper may add at once: the one place the number is worked out, read by the server's own
 * clamp and refusal (class-cart-proxy.php, class-cart-limits.php) and by the buy box's quantity control, so the control
 * never offers a number the server would not accept.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

if ( ! function_exists( 'sgs_stock_share_cap' ) ) {

	/**
	 * The most one add may take of a stock-managed item: 30% of the stock, at least 1.
	 *
	 * @param int $stock Stock quantity.
	 * @return int
	 */
	function sgs_stock_share_cap( int $stock ): int {
		return max( 1, (int) floor( $stock * 0.3 ) );
	}

	/**
	 * The quantities one add of this product (a simple product or one variation) may carry: the least, the most
	 * (0 when nothing limits it) and the step. The limits are the stricter of WooCommerce's own purchase quantities,
	 * the `woocommerce_quantity_input_args` filter and the shop's stock share.
	 *
	 * @param \WC_Product $product A simple product or a variation.
	 * @return array{min:int,max:int,step:int}
	 */
	function sgs_quantity_limits( \WC_Product $product ): array {
		$min = max( 1, (int) $product->get_min_purchase_quantity() );
		$max = (int) $product->get_max_purchase_quantity(); // -1 when WooCommerce sets no limit.

		$args = (array) apply_filters(
			'woocommerce_quantity_input_args',
			array(
				'input_id'     => 'quantity_' . $product->get_id(),
				'input_name'   => 'quantity',
				'input_value'  => $min,
				'min_value'    => $min,
				'max_value'    => $max,
				'step'         => method_exists( $product, 'get_purchase_quantity_step' ) ? (int) $product->get_purchase_quantity_step() : 1,
				'classes'      => array(),
				'product_name' => $product->get_name(),
			),
			$product
		);
		$min  = max( $min, (int) ( $args['min_value'] ?? 0 ) );
		$own  = method_exists( $product, 'get_purchase_quantity_step' ) ? (int) $product->get_purchase_quantity_step() : 1;
		$step = max( 1, $own, (int) ( $args['step'] ?? 1 ) );
		$max  = max( 0, $max );
		$wish = (int) ( $args['max_value'] ?? 0 );
		if ( $wish > 0 ) {
			$max = 0 === $max ? $wish : min( $max, $wish );
		}

		$stock = $product->get_stock_quantity();
		if ( null !== $stock ) {
			$share = sgs_stock_share_cap( (int) $stock );
			$max   = 0 === $max ? $share : min( $max, $share );
		}
		if ( $product->is_sold_individually() ) {
			$max = 1;
		}
		if ( $max > 0 ) {
			$min = min( $min, $max );
			$max = $min + intdiv( $max - $min, $step ) * $step;
		}

		return array(
			'min'  => $min,
			'max'  => $max,
			'step' => $step,
		);
	}

	/**
	 * Whether WooCommerce's own quantity control would show for a product at all (QuantitySelector::render): it must be
	 * purchasable, not sold individually, and not down to its last one of managed stock with no backorders.
	 *
	 * @param \WC_Product $product A simple or variable product.
	 * @return bool
	 */
	function sgs_quantity_offered( \WC_Product $product ): bool {
		if ( ! $product->is_purchasable() || $product->is_sold_individually() ) {
			return false;
		}
		return ! ( $product->managing_stock() && $product->get_stock_quantity() <= 1 && ! $product->backorders_allowed() );
	}

	/**
	 * Whether limits leave a shopper any choice of number.
	 *
	 * @param array{min:int,max:int,step:int} $limits From sgs_quantity_limits().
	 * @return bool
	 */
	function sgs_quantity_has_choice( array $limits ): bool {
		return 0 === $limits['max'] || $limits['max'] > $limits['min'];
	}
}
