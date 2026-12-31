<?php
/**
 * The buy box's quantity control (showQuantity): a minus button, a number a shopper can type in and a plus button beside
 * the add button, offered where WooCommerce's own quantity control would be. The limits are the ones the server's clamp
 * uses (includes/helpers-quantity-limits.php); product-card/quantity.js keeps the number inside them.
 *
 * @package SGS\Blocks
 */

defined( 'ABSPATH' ) || exit;

require_once dirname( __DIR__, 3 ) . '/includes/helpers-quantity-limits.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-qty-stepper.php';
require_once dirname( __DIR__, 3 ) . '/includes/helpers-configurator-pricing.php';

if ( ! function_exists( 'sgs_buybox_quantity_state' ) ) {

	/**
	 * What the control starts with, or null where none is printed: the setting is off or the product cannot sell more than
	 * one (WooCommerce's own rule).
	 *
	 * @param array       $attributes   Block attributes.
	 * @param \WC_Product $product      The simple or variable product.
	 * @param array       $manifest     Product_Manifest output.
	 * @param string      $tax_mode     The price's tax display mode.
	 * @param int         $decimals     Price decimals.
	 * @param string      $price_suffix The shop's price suffix.
	 * @return array{id:int,name:string,qty:int,limits:array,limit:array,total:string,hidden:bool}|null
	 */
	function sgs_buybox_quantity_state( array $attributes, \WC_Product $product, array $manifest, string $tax_mode, int $decimals, string $price_suffix ): ?array {
		if ( empty( $attributes['showQuantity'] ) || ! sgs_quantity_offered( $product ) ) {
			return null;
		}
		$variable = $product->is_type( 'variable' );
		$limits = array();
		$choice = false;
		foreach ( (array) $manifest['combos'] as $key => $combo ) {
			$one = $variable ? wc_get_product( (int) ( $combo['variationId'] ?? 0 ) ) : $product;
			if ( ! $one ) {
				continue;
			}
			$limits[ $key ] = sgs_quantity_limits( $one );
			$choice         = $choice || sgs_quantity_has_choice( $limits[ $key ] );
		}
		$key = $manifest['defaultKey'];
		if ( ! $choice || ! isset( $limits[ $key ] ) ) {
			return null;
		}

		$qty   = $limits[ $key ]['min'];
		$total = $manifest['combos'][ $key ];
		foreach ( array( 'priceMinor', 'exMinor', 'taxMinor' ) as $amount ) {
			if ( isset( $total[ $amount ] ) ) {
				$total[ $amount ] *= $qty;
			}
		}

		return array(
			'id'     => (int) $product->get_id(),
			'name'   => wp_strip_all_tags( $product->get_name() ),
			'qty'    => $qty,
			'limits' => $limits,
			'limit'  => $limits[ $key ],
			'total'  => sgs_configurator_mode_price( $total, $tax_mode, $decimals, $price_suffix ),
			'hidden' => ! sgs_quantity_has_choice( $limits[ $key ] ),
		);
	}

	/**
	 * The store's context keys for the control.
	 *
	 * @param array  $state      From sgs_buybox_quantity_state().
	 * @param string $product_id The context's productId: the number counts for this product's add only.
	 * @return array
	 */
	function sgs_buybox_quantity_context( array $state, string $product_id ): array {
		$limit = $state['limit'];
		return array(
			'qtyFor'       => $product_id,
			'qty'          => $state['qty'],
			'qtyLimits'    => $state['limits'],
			'qtyHidden'    => $state['hidden'],
			'qtyAtMin'     => true,
			'qtyAtMax'     => 0 < $limit['max'] && $state['qty'] >= $limit['max'],
			'totalDisplay' => $state['total'],
			'qtySaid'      => '',
			'qtyWords'     => array(
				/* translators: %d: quantity. */
				'now'   => __( 'Quantity %d', 'sgs-blocks' ),
				/* translators: %d: quantity. */
				'most'  => __( 'Quantity changed to %d, the most you can buy', 'sgs-blocks' ),
				/* translators: %d: quantity. */
				'least' => __( 'Quantity changed to %d, the least you can buy', 'sgs-blocks' ),
				/* translators: %d: quantity. */
				'step'  => __( 'Quantity changed to %d', 'sgs-blocks' ),
			),
		);
	}

	/**
	 * The control's markup.
	 *
	 * @param array $state From sgs_buybox_quantity_state().
	 * @return string Escaped HTML.
	 */
	function sgs_buybox_quantity_html( array $state ): string {
		$limit = $state['limit'];
		$name  = $state['name'];

		// One template, so the pill's parts stay nested for the gates that read the markup.
		return sprintf(
			'<div class="sgs-buybox__quantity" data-product="%1$d" data-wp-watch="callbacks.syncQuantity" data-wp-bind--hidden="context.qtyHidden"%2$s>'
			. '<button type="button" class="sgs-buybox__quantity-step sgs-buybox__quantity-step--less" aria-label="%3$s" data-wp-on--click="actions.quantityLess" data-wp-bind--aria-disabled="context.qtyAtMin" aria-disabled="true"><span aria-hidden="true">&minus;</span></button>'
			. '<input type="number" class="sgs-buybox__quantity-number" name="quantity" value="%4$d" min="%5$d"%6$s step="%7$d" inputmode="numeric" autocomplete="off" aria-label="%8$s" data-wp-on--change="actions.quantityTyped">'
			. '<button type="button" class="sgs-buybox__quantity-step sgs-buybox__quantity-step--more" aria-label="%9$s" data-wp-on--click="actions.quantityMore" data-wp-bind--aria-disabled="context.qtyAtMax"%10$s><span aria-hidden="true">+</span></button>'
			. '<span class="sgs-buybox__quantity-said sgs-sr-only" role="status" aria-live="polite" data-wp-text="context.qtySaid"></span>'
			. '</div>',
			$state['id'],
			$state['hidden'] ? ' hidden' : '',
			/* translators: %s: product name. */
			esc_attr( sprintf( __( 'Reduce quantity of %s', 'sgs-blocks' ), $name ) ),
			$state['qty'],
			$limit['min'],
			0 < $limit['max'] ? ' max="' . (int) $limit['max'] . '"' : '',
			$limit['step'],
			/* translators: %s: product name. */
			esc_attr( sprintf( __( '%s quantity', 'sgs-blocks' ), $name ) ),
			/* translators: %s: product name. */
			esc_attr( sprintf( __( 'Increase quantity of %s', 'sgs-blocks' ), $name ) ),
			0 < $limit['max'] && $state['qty'] >= $limit['max'] ? ' aria-disabled="true"' : ''
		);
	}

	/**
	 * The control's saved look, scoped to this block. With no corner setting of its own the pill takes the add button's
	 * saved corners (addToCartBorderRadius).
	 *
	 * @param array  $attributes Block attributes.
	 * @param string $root       The block's own selector.
	 * @return string CSS, empty when nothing is set.
	 */
	function sgs_buybox_quantity_css( array $attributes, string $root ): string {
		$pill = $root . ' .sgs-buybox__quantity';
		$attributes = sgs_qty_stepper_inherit_radius( $attributes, 'quantity', 'addToCartBorderRadius' );
		$border = sgs_border_element_decls(
			$attributes,
			'quantity',
			$pill,
			array(
				'colour' => array(
					'base'  => 'quantityBorderColour',
					'hover' => 'quantityBorderColourHover',
				),
				'radius' => 'quantityRadius',
			)
		);
		$css    = sgs_qty_stepper_css(
			$pill,
			array_merge(
				array(
					sgs_text_states_css( $pill, $attributes, array( 'base' => 'quantityColour', 'hover' => 'quantityColourHover' ) ),
					sgs_fill_states_css( $pill, $attributes, array( 'base' => 'quantityBg', 'hover' => 'quantityBgHover' ) ),
				),
				sgs_cart_border_rules( $border, $pill, ':focus-within' )
			),
			$attributes['quantityHeight'] ?? null,
			'--sgs-buybox-qty-height'
		);

		$keys  = sgs_object_attr_keys( 'sgs/buybox' );
		$css[] = sgs_typography_css_rule( $attributes, 'quantityNumber', $pill . ' .sgs-buybox__quantity-number', '', false, false, $keys );
		$css[] = sgs_typography_css_rule( $attributes, 'quantityStep', $pill . ' .sgs-buybox__quantity-step', '', false, false, $keys );

		foreach (
			array(
				array( $pill . ' .sgs-buybox__quantity-number', 'quantityNumberWidth', array( '--sgs-buybox-qty-number-width', 'min-width' ) ),
				array( $pill . ' .sgs-buybox__quantity-step', 'quantityStepWidth', array( '--sgs-buybox-qty-step-width' ) ),
				array( $root . ' .buybox__cart-form--with-quantity', 'quantityGap', array( 'gap' ) ),
			) as $row
		) {
			if ( empty( $attributes[ $row[1] ] ) || ! is_array( $attributes[ $row[1] ] ) ) {
				continue;
			}
			$specs = array();
			foreach ( $row[2] as $property ) {
				$specs[] = array(
					'value'        => $attributes[ $row[1] ],
					'css'          => $property,
					'box'          => false,
					'unit_default' => 'px',
				);
			}
			$css[] = sgs_emit_responsive_css( $row[0], $specs );
		}

		return implode( '', array_filter( $css ) );
	}
}
