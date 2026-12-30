<?php
/**
 * Orders list for sgs/account (ordersRowList on): one bordered row per order, each row a link to the order, built from
 * WooCommerce's own order data (the template's customer orders, `wc_get_order_status_name`, the order's own URL).
 * Pagination, the before/after hooks and the empty state stay WooCommerce's. The order number, date and money helpers
 * here are shared with the order detail so both views print the same id, date and price format.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-account-button-icon.php';

if ( ! function_exists( 'sgs_account_order_status_name' ) ) {
	/**
	 * The words on an order's status pill: the client's wording for the status (`orderStatusLabels`, keyed by the
	 * status slug without the `wc-` prefix), else WooCommerce's own status name. Plain text: callers escape it.
	 *
	 * @param string $status     The order's status slug (with or without `wc-`).
	 * @param array  $attributes Block attributes.
	 * @return string
	 */
	function sgs_account_order_status_name( string $status, array $attributes ): string {
		$slug   = 0 === strpos( $status, 'wc-' ) ? substr( $status, 3 ) : $status;
		$labels = is_array( $attributes['orderStatusLabels'] ?? null ) ? $attributes['orderStatusLabels'] : array();
		$own    = isset( $labels[ $slug ] ) && is_scalar( $labels[ $slug ] ) ? trim( (string) $labels[ $slug ] ) : '';
		return '' !== $own ? $own : (string) wc_get_order_status_name( $slug );
	}
}

if ( ! function_exists( 'sgs_account_order_pill_name' ) ) {
	/**
	 * The words on one order's status pill. As `sgs_account_order_status_name()`, except that a completed order the
	 * delivery wait (`orderDeliveredAfterDays`) has moved to the last step takes the `delivered` wording of
	 * `orderStatusLabels`; empty keeps the `completed` wording. Plain text: callers escape it.
	 *
	 * @param \WC_Order $order      The order.
	 * @param array     $attributes Block attributes.
	 * @return string
	 */
	function sgs_account_order_pill_name( $order, array $attributes ): string {
		$status = (string) $order->get_status();
		if ( 'completed' === $status && 'delivered' === sgs_account_order_step_for_order( $order, $attributes ) && 'dispatched' === ( $attributes['orderCompletedStep'] ?? '' ) ) {
			$labels = is_array( $attributes['orderStatusLabels'] ?? null ) ? $attributes['orderStatusLabels'] : array();
			$own    = isset( $labels['delivered'] ) && is_scalar( $labels['delivered'] ) ? trim( (string) $labels['delivered'] ) : '';
			if ( '' !== $own ) {
				return $own;
			}
		}
		return sgs_account_order_status_name( $status, $attributes );
	}
}

if ( ! function_exists( 'sgs_account_order_number' ) ) {
	/**
	 * The order's number as the block prints it: WooCommerce's own order number, which carries the site's order number prefix
	 * (includes/class-order-number.php) when one is set.
	 *
	 * @param \WC_Order $order      The order.
	 * @param array     $attributes Block attributes.
	 * @return string Plain text.
	 */
	function sgs_account_order_number( $order, array $attributes ): string {
		return (string) $order->get_order_number();
	}
}

if ( ! function_exists( 'sgs_account_order_date' ) ) {
	/**
	 * The order's creation date in the block's date format (empty = the site's format).
	 *
	 * @param \WC_Order $order      The order.
	 * @param array     $attributes Block attributes.
	 * @param bool      $alone      Whether to print the date without the words the format opens with ("Placed Sat 5 Dec"),
	 *                              for a place whose own label says them.
	 * @return string Plain text.
	 */
	function sgs_account_order_date( $order, array $attributes, bool $alone = false ): string {
		$created = $order->get_date_created();
		if ( ! $created ) {
			return '';
		}
		$format = trim( (string) ( $attributes['ordersDateFormat'] ?? '' ) );
		if ( $alone ) {
			$plain  = (string) preg_replace( '/^(?:\\\\.|\s)+/su', '', $format );
			$format = '' !== $plain ? $plain : $format;
		}
		return (string) $created->date_i18n( '' !== $format ? $format : (string) get_option( 'date_format' ) );
	}
}

if ( ! function_exists( 'sgs_account_money' ) ) {
	/**
	 * A price as WooCommerce formats it, with whole-pound amounts printed without the pence when `ordersTrimZeros` is on.
	 *
	 * @param float|int|string $amount     The amount.
	 * @param array            $attributes Block attributes.
	 * @return string Escaped HTML.
	 */
	function sgs_account_money( $amount, array $attributes ): string {
		$args = ! empty( $attributes['ordersTrimZeros'] ) && 0.0 === fmod( (float) $amount, 1.0 ) ? array( 'decimals' => 0 ) : array();
		return wp_kses_post( (string) wc_price( $amount, $args ) );
	}
}

if ( ! function_exists( 'sgs_account_order_line_name' ) ) {
	/**
	 * The name an order line goes by in a one-line summary: the product's name when the line still carries its variation's
	 * own name (which lists the attributes), else the line's name (a simple product, or a name the shop's wording set).
	 *
	 * @param \WC_Order_Item_Product $item The order line.
	 * @return string Plain text.
	 */
	function sgs_account_order_line_name( $item ): string {
		$name    = (string) $item->get_name();
		$product = method_exists( $item, 'get_product' ) ? $item->get_product() : null;
		if ( ! $product || ! method_exists( $product, 'is_type' ) || ! $product->is_type( 'variation' ) || (string) $product->get_name() !== $name ) {
			return $name;
		}
		return (string) $product->get_title();
	}
}

if ( ! function_exists( 'sgs_account_order_names_line' ) ) {
	/**
	 * An order's item names as one line, comma-separated. An order holding an item with add-ons ends with the shop's words
	 * for that (`orderEndingWithAddons` in the shop wording), which are empty unless the shop sets them.
	 *
	 * @param \WC_Order $order The order.
	 * @param string[]  $names One name per line item.
	 * @return string Plain text.
	 */
	function sgs_account_order_names_line( $order, array $names ): string {
		$line   = implode( ', ', $names );
		$ending = function_exists( '\\SGS\\Blocks\\sgs_cart_line_summary_wording' ) ? \SGS\Blocks\sgs_cart_line_summary_wording()['orderEndingWithAddons'] : '';
		if ( '' === $ending ) {
			return $line;
		}
		// The add-on price list saves a line's chosen add-ons on the order under this label.
		$label = (string) apply_filters( 'sgs_addon_cart_label', __( 'Options', 'sgs-blocks' ) );
		foreach ( $order->get_items() as $item ) {
			if ( '' !== (string) $item->get_meta( $label ) ) {
				return $line . $ending;
			}
		}
		return $line;
	}
}

if ( ! function_exists( 'sgs_account_order_summary' ) ) {
	/**
	 * The items of an order as one line: each product's brand and name (see sgs_account_order_names_line).
	 *
	 * @param \WC_Order $order The order.
	 * @return string Plain text.
	 */
	function sgs_account_order_summary( $order ): string {
		$names = array();
		foreach ( $order->get_items() as $item ) {
			$brands  = function_exists( 'wp_get_post_terms' ) ? wp_get_post_terms( (int) $item->get_product_id(), 'product_brand', array( 'fields' => 'names' ) ) : array();
			$brand   = is_array( $brands ) && isset( $brands[0] ) ? (string) $brands[0] : '';
			$names[] = trim( $brand . ' ' . sgs_account_order_line_name( $item ) );
		}
		return sgs_account_order_names_line( $order, $names );
	}
}

if ( ! function_exists( 'sgs_account_order_thumbs_html' ) ) {
	/**
	 * A strip of an order's product thumbnails (WooCommerce's own product image, no alt text: the product names sit beside it).
	 * The dashboard's latest-order card and the orders list rows both print it.
	 *
	 * @param \WC_Order $order The order.
	 * @param string    $tag   Container tag: 'div' in a card, 'span' inside a link row (phrasing content only).
	 * @param int       $max   Most thumbnails shown.
	 * @return string Escaped HTML, or '' when the order has no product with an image slot.
	 */
	function sgs_account_order_thumbs_html( $order, string $tag = 'div', int $max = 4 ): string {
		$tag    = 'span' === $tag ? 'span' : 'div';
		$images = '';
		foreach ( array_slice( $order->get_items(), 0, $max ) as $item ) {
			$product = $item->get_product();
			if ( ! $product ) {
				continue;
			}
			$images .= wp_kses_post( $product->get_image( 'thumbnail', array( 'alt' => '' ) ) );
		}
		return '' === $images ? '' : '<' . $tag . ' class="sgs-account__order-thumbs">' . $images . '</' . $tag . '>';
	}
}

if ( ! function_exists( 'sgs_account_order_count_text' ) ) {
	/**
	 * The item count line of an order row ("3 items"): the block's wording for one and for many (`{count}` is the number),
	 * else translatable defaults chosen with `_n()`.
	 *
	 * @param \WC_Order $order      The order.
	 * @param array     $attributes Block attributes.
	 * @return string Plain text, '' for an order with no items.
	 */
	function sgs_account_order_count_text( $order, array $attributes ): string {
		$count = (int) $order->get_item_count();
		if ( $count < 1 ) {
			return '';
		}
		$own = trim( (string) ( $attributes[ 1 === $count ? 'ordersRowItemCountOne' : 'ordersRowItemCountMany' ] ?? '' ) );
		if ( '' !== $own ) {
			return str_replace( '{count}', (string) $count, $own );
		}
		/* translators: %d: number of items in the order. */
		return sprintf( _n( '%d item', '%d items', $count, 'sgs-blocks' ), $count );
	}
}

if ( ! function_exists( 'sgs_account_orders_list_html' ) ) {
	/**
	 * The order rows.
	 *
	 * @param array $orders     WC_Order objects.
	 * @param array $attributes Block attributes.
	 * @return string Escaped HTML.
	 */
	function sgs_account_orders_list_html( array $orders, array $attributes ): string {
		$chevron = '<svg class="sgs-account__order-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"></path></svg>';
		$thumbs  = ! empty( $attributes['ordersRowThumbs'] );
		$counts  = ! empty( $attributes['ordersRowItemCount'] );
		$view    = trim( (string) ( $attributes['ordersRowViewLabel'] ?? '' ) );
		$end_tag = $chevron;
		if ( '' !== $view ) {
			// A text label (with the chosen icon after it) stands in for the chevron.
			$view_icon = (string) ( $attributes['ordersRowViewIcon'] ?? '' );
			$end_tag   = '<span class="sgs-account__order-view' . ( '' !== $view_icon ? ' sgs-account__order-view--has-icon' : '' ) . '">' . esc_html( $view ) . sgs_account_button_icon_markup( $view_icon, false ) . '</span>';
		}
		$html = '<div class="sgs-account__orders-list' . ( $counts ? ' sgs-account__orders-list--item-count' : '' ) . '">';
		foreach ( $orders as $order ) {
			if ( ! is_object( $order ) || ! method_exists( $order, 'get_order_number' ) ) {
				continue;
			}
			$html .= '<a class="sgs-account__order sgs-account__order--status-' . esc_attr( (string) $order->get_status() ) . '" href="' . esc_url( (string) $order->get_view_order_url() ) . '">'
				. '<span class="sgs-account__order-id"><span class="sgs-account__order-number">' . esc_html( sgs_account_order_number( $order, $attributes ) ) . '</span>'
				. '<span class="sgs-account__order-date">' . esc_html( sgs_account_order_date( $order, $attributes ) ) . ( $counts && '' !== sgs_account_order_count_text( $order, $attributes ) ? ' <span class="sgs-account__order-count">' . esc_html( sgs_account_order_count_text( $order, $attributes ) ) . '</span>' : '' ) . '</span></span>'
				. '<span class="sgs-account__order-summary' . ( $thumbs ? ' sgs-account__order-summary--thumbs' : '' ) . '">' . ( $thumbs ? sgs_account_order_thumbs_html( $order, 'span' ) : '' ) . '<span class="sgs-account__order-names">' . esc_html( sgs_account_order_summary( $order ) ) . '</span></span>'
				. '<span class="sgs-account__order-status">' . esc_html( sgs_account_order_pill_name( $order, $attributes ) ) . '</span>'
				. '<span class="sgs-account__order-end"><span class="sgs-account__order-total">' . sgs_account_money( (float) $order->get_total(), $attributes ) . '</span>' . $end_tag . '</span>'
				. '</a>';
		}
		return $html . '</div>';
	}
}
