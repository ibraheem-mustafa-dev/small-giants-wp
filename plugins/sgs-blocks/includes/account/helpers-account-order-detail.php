<?php
/**
 * Order detail for sgs/account: a back link, the order heading with its status pill, a progress line, the item rows,
 * the address / payment / total boxes and a WhatsApp card, each part switched on by its own setting (all off by default,
 * so a site that sets none keeps WooCommerce's own view-order page). The orders list can also carry a summary column
 * naming the items. Wording is entered in the block, not here.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/helpers-account-orders-list.php';
require_once __DIR__ . '/helpers-account-gift-note.php';
require_once dirname( __DIR__ ) . '/helpers-link-source.php';
require_once dirname( __DIR__ ) . '/helpers-brand-glyphs.php';
require_once dirname( __DIR__ ) . '/helpers-order-pickup.php';

if ( ! function_exists( 'sgs_account_order_steps' ) ) {
	/**
	 * The progress steps of one order: the four WooCommerce-status steps, each with the client's label (a step with no
	 * label is left out; a local pickup order uses its own labels for the last two). The current step comes from the
	 * order's status; a cancelled, refunded or failed order has no track.
	 *
	 * @param \WC_Order $order      The order.
	 * @param array     $attributes Block attributes.
	 * @return array<int,array{label:string,note:string,done:bool,current:bool}> Empty when the order has no track.
	 */
	function sgs_account_order_steps( $order, array $attributes ): array {
		$current = sgs_account_order_step_for_order( $order, $attributes );
		if ( '' === $current ) {
			return array();
		}
		$pickup  = sgs_order_is_pickup( $order );
		$text    = static function ( string $key ) use ( $attributes ): string {
			return trim( (string) ( $attributes[ $key ] ?? '' ) );
		};
		$labels  = array(
			'placed'     => $text( 'orderStepPlaced' ),
			'processing' => $text( 'orderStepProcessing' ),
			'dispatched' => $pickup && '' !== $text( 'orderStepReady' ) ? $text( 'orderStepReady' ) : $text( 'orderStepDispatched' ),
			'delivered'  => $pickup && '' !== $text( 'orderStepCollected' ) ? $text( 'orderStepCollected' ) : $text( 'orderStepDelivered' ),
		);
		$notes   = array(
			'placed'     => $text( 'orderStepPlacedNote' ),
			'processing' => $text( 'orderStepProcessingNote' ),
			'dispatched' => $text( 'orderStepDispatchedNote' ),
			'delivered'  => $text( 'orderStepDeliveredNote' ),
		);
		$date    = sgs_account_order_date( $order, $attributes, true );
		$reached = array_search( $current, sgs_account_step_order(), true );
		$steps   = array();
		foreach ( sgs_account_step_order() as $index => $key ) {
			if ( '' === $labels[ $key ] ) {
				continue;
			}
			$steps[] = array(
				'label'   => $labels[ $key ],
				'note'    => str_replace( '{date}', $date, $notes[ $key ] ),
				'done'    => $index <= (int) $reached,
				'current' => false,
			);
		}
		// The current step is the last one reached; when the order's own step has no label it is the nearest shown before it.
		$last = -1;
		foreach ( $steps as $position => $step ) {
			if ( $step['done'] ) {
				$last = $position;
			}
		}
		if ( $last >= 0 ) {
			$steps[ $last ]['current'] = true;
		}
		return $steps;
	}
}

if ( ! function_exists( 'sgs_account_order_item_names' ) ) {
	/**
	 * The product names of an order as one line, for the orders list's summary column.
	 *
	 * @param \WC_Order $order The order.
	 * @return string Plain text.
	 */
	function sgs_account_order_item_names( $order ): string {
		$names = array();
		foreach ( $order->get_items() as $item ) {
			$names[] = sgs_account_order_line_name( $item );
		}
		return sgs_account_order_names_line( $order, $names );
	}
}

if ( ! function_exists( 'sgs_account_order_box' ) ) {
	/**
	 * One titled box of the order detail.
	 *
	 * @param string $title Box title.
	 * @param string $inner Escaped inner HTML.
	 * @param bool   $text  True for a box of plain text (address, payment): block flow, no row layout.
	 * @return string Escaped HTML.
	 */
	function sgs_account_order_box( string $title, string $inner, bool $text = false ): string {
		return '<div class="sgs-account__od-box' . ( $text ? ' sgs-account__od-box--text' : '' ) . '"><div class="sgs-account__od-box-title">' . esc_html( $title ) . '</div>' . $inner . '</div>';
	}
}

if ( ! function_exists( 'sgs_account_order_items_html' ) ) {
	/**
	 * The item rows: photo, brand, name, the item's options line and the line total.
	 *
	 * @param \WC_Order $order The order.
	 * @return string Escaped HTML.
	 */
	function sgs_account_order_items_html( $order, array $attributes = array() ): string {
		$heading = trim( (string) ( $attributes['orderDetailItemsHeading'] ?? '' ) );
		$qty     = ! empty( $attributes['orderDetailItemQtyFirst'] );
		$html    = '<div class="sgs-account__od-items' . ( $qty ? ' sgs-account__od-items--qty-first' : '' ) . '">'
			. ( '' !== $heading ? '<div class="sgs-account__od-items-title">' . esc_html( $heading ) . '</div>' : '' );
		foreach ( $order->get_items() as $item ) {
			$product = $item->get_product();
			$image_id = $product ? (int) $product->get_image_id() : 0;
			if ( 0 === $image_id && $product && function_exists( 'wc_get_product' ) ) {
				$parent   = wc_get_product( (int) $item->get_product_id() );
				$image_id = $parent ? (int) $parent->get_image_id() : 0;
			}
			$image   = $image_id ? wp_get_attachment_image_url( $image_id, 'thumbnail' ) : '';
			$brands  = function_exists( 'wp_get_post_terms' ) ? wp_get_post_terms( (int) $item->get_product_id(), 'product_brand', array( 'fields' => 'names' ) ) : array();
			$brand   = is_array( $brands ) && isset( $brands[0] ) ? (string) $brands[0] : '';
			$meta    = function_exists( 'wc_display_item_meta' ) ? trim(
				wp_strip_all_tags(
					(string) wc_display_item_meta(
						$item,
						array(
							'echo'         => false,
							'before'       => '',
							'after'        => '',
							'separator'    => ' · ',
							'label_before' => '',
							'label_after'  => ': ',
						)
					)
				)
			) : '';
			$html   .= '<div class="sgs-account__od-item"><div class="sgs-account__od-item-photo">'
				. ( $image ? '<img src="' . esc_url( (string) $image ) . '" alt="" loading="lazy">' : '' )
				. '</div><div class="sgs-account__od-item-info">'
				. ( '' !== $brand ? '<div class="sgs-account__od-item-brand">' . esc_html( $brand ) . '</div>' : '' )
				. '<div class="sgs-account__od-item-name">' . ( $qty ? '<span class="sgs-account__od-item-qty">' . esc_html( (string) (int) $item->get_quantity() ) . ' &times; </span>' : '' ) . esc_html( (string) $item->get_name() ) . '</div>'
				. ( '' !== $meta ? '<div class="sgs-account__od-item-meta">' . esc_html( $meta ) . '</div>' : '' )
				. '</div><div class="sgs-account__od-item-total">' . sgs_account_money( (float) $item->get_total() + (float) $item->get_total_tax(), $attributes ) . '</div></div>';
		}
		return $html . '</div>';
	}
}

if ( ! function_exists( 'sgs_account_order_again_url' ) ) {
	/**
	 * WooCommerce's own order-again address for an order: its nonce'd `order_again` link on the cart page, which
	 * `WC_Form_Handler::order_again()` turns into a refilled cart. Empty unless the visitor is signed in, may view the
	 * order and the order's status is one WooCommerce allows for order again (`woocommerce_valid_order_statuses_for_order_again`,
	 * default completed), the same rules as `woocommerce_order_again_button()`.
	 *
	 * @param \WC_Order $order The order.
	 * @return string
	 */
	function sgs_account_order_again_url( $order ): string {
		if ( ! is_user_logged_in() || ! current_user_can( 'view_order', (int) $order->get_id() ) || ! function_exists( 'wc_get_cart_url' ) ) {
			return '';
		}
		$statuses = (array) apply_filters( 'woocommerce_valid_order_statuses_for_order_again', array( 'completed' ) ); // phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- WooCommerce's own filter.
		if ( ! $order->has_status( $statuses ) ) {
			return '';
		}
		return (string) wp_nonce_url( add_query_arg( 'order_again', $order->get_id(), wc_get_cart_url() ), 'woocommerce-order_again' );
	}
}

if ( ! function_exists( 'sgs_account_order_again_lines' ) ) {
	/**
	 * The order's items as request bodies for the SGS cart proxy (`{ id, quantity, variation }`), so "order again" can add
	 * them in place beside what the basket already holds. An item whose product no longer exists is left out, as
	 * WooCommerce's own order-again leaves it out.
	 *
	 * @param \WC_Order $order The order.
	 * @return array<int,array<string,mixed>>
	 */
	function sgs_account_order_again_lines( $order ): array {
		$lines = array();
		foreach ( is_callable( array( $order, 'get_items' ) ) ? $order->get_items() : array() as $item ) {
			$product  = is_callable( array( $item, 'get_product' ) ) ? $item->get_product() : null;
			$quantity = $product ? (int) $item->get_quantity() : 0;
			if ( $quantity <= 0 ) {
				continue;
			}
			$variation_id = is_callable( array( $item, 'get_variation_id' ) ) ? (int) $item->get_variation_id() : 0;
			$line         = array(
				'id'       => $variation_id > 0 ? $variation_id : (int) $item->get_product_id(),
				'quantity' => $quantity,
			);
			if ( $variation_id > 0 ) {
				// An attribute the variation leaves open ("any") takes the value the customer chose, held on the item.
				foreach ( (array) $product->get_variation_attributes() as $key => $value ) {
					$name                = (string) preg_replace( '/^attribute_/', '', (string) $key );
					$line['variation'][] = array(
						'attribute' => $name,
						'value'     => '' !== (string) $value ? (string) $value : (string) $item->get_meta( $name, true ),
					);
				}
			}
			// Pick-and-mix choices saved with the order line, in the shape the cart proxy's `picks` argument takes. A line
			// without them is sent bare, and the proxy refuses a product that needs them, so the link is followed instead.
			$picks = is_callable( array( $item, 'get_meta' ) ) ? $item->get_meta( '_sgs_picks', true ) : array();
			foreach ( is_array( $picks ) ? $picks : array() as $group => $counts ) {
				foreach ( (array) $counts as $slug => $count ) {
					$line['picks'][ (string) $group ][] = array(
						'slug'  => (string) $slug,
						'count' => (int) $count,
					);
				}
			}
			$lines[] = $line;
		}
		return $lines;
	}
}

if ( ! function_exists( 'sgs_account_order_wc_table_html' ) ) {
	/**
	 * WooCommerce's order table for one order (`woocommerce_order_details_table`: the items, totals and customer details
	 * its view-order page prints), wrapped as the order page's `__od-table` part; '' without WooCommerce.
	 *
	 * @param object $order WC_Order.
	 * @return string
	 */
	function sgs_account_order_wc_table_html( $order ): string {
		if ( ! function_exists( 'woocommerce_order_details_table' ) || ! is_callable( array( $order, 'get_id' ) ) ) {
			return '';
		}
		ob_start();
		woocommerce_order_details_table( (int) $order->get_id() );
		$table = trim( (string) ob_get_clean() );
		return '' !== $table ? '<div class="sgs-account__od-table">' . $table . '</div>' : '';
	}
}

if ( ! function_exists( 'sgs_account_order_detail_html' ) ) {
	/**
	 * The order detail page for one order, from the block's settings.
	 *
	 * @param \WC_Order $order      The order.
	 * @param array     $attributes Block attributes.
	 * @return string Escaped HTML.
	 */
	function sgs_account_order_detail_html( $order, array $attributes ): string {
		$text = static function ( string $key, string $fallback = '' ) use ( $attributes ): string {
			$value = trim( (string) ( $attributes[ $key ] ?? '' ) );
			return '' !== $value ? $value : $fallback;
		};
		$on   = static function ( string $key ) use ( $attributes ): bool {
			return ! empty( $attributes[ $key ] );
		};
		$date = sgs_account_order_date( $order, $attributes );
		$num  = sgs_account_order_number( $order, $attributes );
		$fill = static function ( string $template ) use ( $date, $num, $order ): string {
			// An order with no delivery method drops the divider that stands before it ("Placed 19 December · ").
			if ( '' === trim( (string) $order->get_shipping_method() ) ) {
				$template = (string) preg_replace( '/\s*[·•|,–-]?\s*\{method\}/u', '', $template );
			}
			return strtr(
				esc_html( $template ),
				array(
					'{date}'   => esc_html( $date ),
					'{method}' => esc_html( (string) $order->get_shipping_method() ),
					'{order}'  => esc_html( $num ),
				)
			);
		};

		$html = '<div class="sgs-account__od">';
		if ( '' !== $text( 'orderDetailBackLabel' ) && function_exists( 'wc_get_endpoint_url' ) ) {
			$html .= '<a class="sgs-account__od-back" href="' . esc_url( (string) wc_get_endpoint_url( 'orders', '', wc_get_page_permalink( 'myaccount' ) ) ) . '">' . esc_html( $text( 'orderDetailBackLabel' ) ) . '</a>';
		}
		$html .= '<div class="sgs-account__od-head"><div><h2 class="sgs-account__heading sgs-account__od-title">' . esc_html( strtr( $text( 'orderDetailTitle', '#{order}' ), array( '{order}' => $num ) ) ) . '</h2>'
			. '<p class="sgs-account__od-placed">' . $fill( $text( 'orderDetailPlacedText', 'Placed {date}' ) ) . '</p></div>'
			. '<span class="sgs-account__od-status sgs-account__od-status--status-' . esc_attr( (string) $order->get_status() ) . '">' . esc_html( sgs_account_order_pill_name( $order, $attributes ) ) . '</span></div>';

		$steps = $on( 'orderDetailProgress' ) ? sgs_account_order_steps( $order, $attributes ) : array();
		if ( array() !== $steps ) {
			$html .= '<ol class="sgs-account__od-steps" aria-label="' . esc_attr( $text( 'orderDetailProgressLabel', 'Progress' ) ) . '">';
			foreach ( $steps as $step ) {
				$html .= '<li class="sgs-account__od-step' . ( $step['done'] ? ' sgs-account__od-step--done' : '' ) . '"' . ( $step['current'] ? ' aria-current="step"' : '' ) . '><span class="sgs-account__od-step-bar"></span><span>' . esc_html( $step['label'] ) . '</span>' . ( '' !== trim( $step['note'] ) ? '<span class="sgs-account__od-step-note">' . esc_html( $step['note'] ) . '</span>' : '' ) . '</li>';
			}
			$html .= '</ol>';
		}
		// `orderDetailSplit`: what was bought and paid in the main column, everything about the order beside it.
		$columns = $on( 'orderDetailSplit' );
		$main    = '';
		$side    = '';
		if ( $on( 'orderDetailItems' ) ) {
			$main .= sgs_account_order_items_html( $order, $attributes );
		}
		if ( ! $on( 'orderDetailItems' ) && ! $on( 'orderDetailBoxes' ) ) {
			// The look switch alone never hides the order: with neither the item rows nor the boxes on, WooCommerce's own
			// order table (the one its view-order page prints) stands in for them.
			$main .= sgs_account_order_wc_table_html( $order );
		}
		if ( $on( 'orderDetailBoxes' ) ) {
			$pickup   = sgs_order_is_pickup( $order );
			$address  = $pickup ? (string) $order->get_shipping_method() : (string) $order->get_formatted_shipping_address( '' );
			$ship_cost = (float) $order->get_shipping_total() + (float) $order->get_shipping_tax();
			$ship_free = $text( 'orderDetailShippingFreeText' );
			$ship_row  = '<div class="sgs-account__od-row"><span>' . esc_html( $text( 'orderDetailShippingLabel', (string) $order->get_shipping_method() ) ) . '</span><span>'
				. ( $ship_cost <= 0 && '' !== $ship_free ? esc_html( $ship_free ) : sgs_account_money( $ship_cost, $attributes ) ) . '</span></div>';
			$about    = sgs_account_order_box( $text( 'orderDetailAddressTitle', 'Delivery address' ), '<p class="sgs-account__od-text">' . nl2br( esc_html( wp_strip_all_tags( str_replace( '<br/>', "\n", $address ) ) ) ) . '</p>', true )
				. sgs_account_order_box( $text( 'orderDetailPaymentTitle', 'Payment' ), '<p class="sgs-account__od-text">' . esc_html( (string) $order->get_payment_method_title() ) . '</p>', true );
			$paid     = sgs_account_order_box(
				$text( 'orderDetailTotalTitle', 'Total' ),
				'<div class="sgs-account__od-row"><span>' . esc_html( $text( 'orderDetailSubtotalLabel', 'Subtotal' ) ) . '</span><span>' . sgs_account_money( (float) $order->get_subtotal(), $attributes ) . '</span></div>'
				. $ship_row
				. '<div class="sgs-account__od-row sgs-account__od-row--total"><span>' . esc_html( $text( 'orderDetailTotalLabel', 'Total' ) ) . '</span><span>' . sgs_account_money( (float) $order->get_total(), $attributes ) . '</span></div>'
			);
			if ( $columns ) {
				$main .= $paid;
				$side .= $about;
			} else {
				$main .= '<div class="sgs-account__od-boxes">' . $about . $paid . '</div>';
			}
		}
		$again_label = trim( (string) ( $attributes['orderDetailOrderAgainLabel'] ?? '' ) );
		$again_url   = $on( 'orderDetailOrderAgain' ) ? sgs_account_order_again_url( $order ) : '';
		if ( '' !== $again_url ) {
			// The data the view script needs to add in place when a basket on the page opens on add; without it (or without the
			// script) the link goes to WooCommerce's own order-again address.
			$again_lines = sgs_account_order_again_lines( $order );
			$again_data  = '';
			$again_note  = '';
			if ( $again_lines ) {
				$again_data = ' data-sgs-again-lines="' . esc_attr( (string) wp_json_encode( $again_lines ) ) . '"'
					. ' data-sgs-again-url="' . esc_url( rest_url( 'sgs/v1/cart/add-item' ) ) . '"'
					. ' data-sgs-again-nonce="' . esc_attr( wp_create_nonce( 'wp_rest' ) ) . '"'
					. ' data-sgs-again-done="' . esc_attr( \SGS\Blocks\Account_Strings::text( 'orderAgainDone', __( 'In your basket ✓', 'sgs-blocks' ) ) ) . '"';
				$again_note = '<span class="sgs-account__od-again-status" role="status"></span>';
			}
			$main .= '<p class="sgs-account__od-again"><a class="sgs-account__od-again-link" href="' . esc_url( $again_url ) . '"' . $again_data . '>' . esc_html( '' !== $again_label ? $again_label : __( 'Order again', 'sgs-blocks' ) ) . '</a>' . $again_note . '</p>';
		}
		$note = sgs_account_gift_note_html( $order, $attributes );
		if ( $columns ) {
			$side .= $note;
		}
		$help_label = trim( (string) ( $attributes['orderDetailHelpLabel'] ?? '' ) );
		$help_href  = '' !== $help_label ? trim( sgs_link_source_href( (string) ( $attributes['orderDetailHelpUrlSource'] ?? '' ), trim( (string) ( $attributes['orderDetailHelpUrl'] ?? '' ) ) ) ) : '';
		$help_href  = '' !== $help_href ? esc_url( $help_href ) : '';
		if ( '' !== $help_href ) {
			// A lead-in line before the link makes a two-part row (modifier --split); empty prints the link alone.
			$help_text = trim( (string) ( $attributes['orderDetailHelpText'] ?? '' ) );
			$side     .= '<p class="sgs-account__od-help' . ( '' !== $help_text ? ' sgs-account__od-help--split' : '' ) . '">'
				. ( '' !== $help_text ? '<span class="sgs-account__od-help-text">' . esc_html( $help_text ) . '</span> ' : '' )
				. '<a class="sgs-account__od-help-link" href="' . $help_href . '">' . esc_html( $help_label ) . '</a></p>';
		}
		$number = preg_replace( '/\D+/', '', (string) ( $attributes['orderDetailWhatsAppNumber'] ?? '' ) );
		if ( $on( 'orderDetailWhatsApp' ) && '' !== (string) $number ) {
			$side .= '<a class="sgs-account__od-chat" href="' . esc_url( 'https://wa.me/' . $number ) . '" target="_blank" rel="noopener"><span class="sgs-account__od-chat-icon" aria-hidden="true">' . sgs_whatsapp_glyph_svg( 'sgs-account__od-chat-glyph', 19 ) . '</span><span class="sgs-account__od-chat-text">'
				. esc_html( $text( 'orderDetailWhatsAppTitle' ) ) . '<span class="sgs-account__od-chat-sub">' . $fill( $text( 'orderDetailWhatsAppText' ) ) . '</span></span></a>';
		}
		if ( ! $columns ) {
			return $html . $main . $side . $note . '</div>';
		}
		return $html . '<div class="sgs-account__od-cols"><div class="sgs-account__od-main">' . $main . '</div>'
			. ( '' !== $side ? '<div class="sgs-account__od-side">' . $side . '</div>' : '' ) . '</div></div>';
	}
}
