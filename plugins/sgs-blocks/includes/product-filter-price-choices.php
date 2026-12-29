<?php
/**
 * Named price choices on the chips of the price filter.
 *
 * `woocommerce/product-filter-chips` inside `woocommerce/product-filter-price` draws one button per row of
 * its `sgsChipPriceChoices` setting (words, a from price, a to price). Each button is a `price` filter item
 * with the value `from|to`, which WooCommerce's own store turns into `min_price` and `max_price`, so the
 * products in a choice follow their prices. Empty (the default) changes nothing.
 *
 * @package SGS\Blocks
 */

namespace SGS\Blocks;

defined( 'ABSPATH' ) || exit;

add_filter( 'render_block', __NAMESPACE__ . '\sgs_price_choices_chips', 8, 3 );
add_filter( 'render_block', __NAMESPACE__ . '\sgs_price_choices_wrapper', 10, 2 );
add_filter( 'woocommerce_blocks_product_filters_selected_items', __NAMESPACE__ . '\sgs_price_choices_selected', 20, 2 );

/**
 * A price as it is written in the address bar: digits, at most two decimals, no trailing zeros.
 *
 * @param mixed $value Saved or requested value.
 * @return string Empty when there is no price above zero.
 */
function sgs_price_choice_amount( $value ): string {
	if ( ! is_scalar( $value ) ) {
		return '';
	}
	$number = (float) preg_replace( '/[^0-9.]/', '', (string) $value );
	return $number > 0 ? rtrim( rtrim( number_format( $number, 2, '.', '' ), '0' ), '.' ) : '';
}

/**
 * The filter items of the saved choices. A row with no words, or with neither price, draws nothing.
 *
 * @param mixed                $rows  The `sgsChipPriceChoices` setting.
 * @param array<string, mixed> $query The request's query arguments.
 * @return array<int, array<string, mixed>>
 */
function sgs_price_choice_items( $rows, array $query ): array {
	$chosen = sgs_price_choice_amount( $query['min_price'] ?? '' ) . '|' . sgs_price_choice_amount( $query['max_price'] ?? '' );
	$items  = array();
	foreach ( is_array( $rows ) ? $rows : array() as $row ) {
		$label = is_array( $row ) ? trim( wp_strip_all_tags( (string) ( $row['label'] ?? '' ) ) ) : '';
		$value = '' === $label ? '|' : sgs_price_choice_amount( $row['from'] ?? '' ) . '|' . sgs_price_choice_amount( $row['to'] ?? '' );
		if ( '|' === $value ) {
			continue;
		}
		$items[] = array(
			'id'        => 'price-' . str_replace( array( '|', '.' ), array( '-', '_' ), $value ),
			'type'      => 'price',
			'value'     => $value,
			'label'     => $label,
			'ariaLabel' => $label,
			'selected'  => $value === $chosen,
			'disabled'  => false,
		);
	}
	return $items;
}

/**
 * The request's query arguments. Read-only: each value used is reduced to a number.
 *
 * @return array<string, mixed>
 */
function sgs_price_choices_query(): array {
	// phpcs:ignore WordPress.Security.NonceVerification.Recommended, WordPress.Security.ValidatedSanitizedInput.InputNotSanitized
	return wp_unslash( $_GET );
}

/**
 * Draw the chips of the saved price choices. The price filter hands its chips no items, so this gives the
 * block instance the items and renders it again; the chips' own filters then act as on any other group.
 * One price range can apply at a time, so these chips always choose one at a time.
 *
 * @param string    $block_content Rendered chips (empty without items).
 * @param array     $block         Parsed block.
 * @param \WP_Block $instance      Block instance.
 * @return string
 */
function sgs_price_choices_chips( $block_content, $block, $instance = null ) {
	if ( 'woocommerce/product-filter-chips' !== ( $block['blockName'] ?? '' ) || ! is_object( $instance ) || ! empty( $instance->context['woocommerce/selectableItems'] ) ) {
		return $block_content;
	}
	$rows = $block['attrs']['sgsChipPriceChoices'] ?? null;
	if ( ! is_array( $rows ) || array() === $rows ) {
		return $block_content;
	}
	$items = sgs_price_choice_items( $rows, sgs_price_choices_query() );
	$draw  = $instance->block_type->render_callback ?? null;
	if ( array() === $items || ! is_callable( $draw ) ) {
		return $block_content;
	}
	$instance->context['woocommerce/selectableItems'] = array(
		'items'          => $items,
		'storeNamespace' => 'woocommerce/product-filters',
		'selectionMode'  => 'single',
		'groupLabel'     => __( 'Price', 'sgs-blocks' ),
	);
	sgs_filter_look_enqueue_actions();
	// The block's render callback reads its wrapper attributes from the block WordPress is rendering, which at this
	// point is the price filter around it.
	$supports = class_exists( '\WP_Block_Supports' );
	$around   = $supports ? \WP_Block_Supports::$block_to_render : null;
	if ( $supports ) {
		\WP_Block_Supports::$block_to_render = $block;
	}
	$html = (string) call_user_func( $draw, $instance->attributes, (string) ( $block['innerHTML'] ?? '' ), $instance );
	if ( $supports ) {
		\WP_Block_Supports::$block_to_render = $around;
	}
	return sgs_filter_look_single_markup( $html );
}

/**
 * The first saved price choices among a block's inner blocks.
 *
 * @param array<int, array<string, mixed>> $blocks Parsed blocks.
 * @return array<int, mixed>
 */
function sgs_price_choices_within( array $blocks ): array {
	foreach ( $blocks as $block ) {
		$rows = 'woocommerce/product-filter-chips' === ( $block['blockName'] ?? '' ) ? ( $block['attrs']['sgsChipPriceChoices'] ?? null ) : null;
		if ( is_array( $rows ) && array() !== $rows ) {
			return $rows;
		}
		$deeper = sgs_price_choices_within( $block['innerBlocks'] ?? array() );
		if ( array() !== $deeper ) {
			return $deeper;
		}
	}
	return array();
}

/**
 * On a price filter that holds price choices: give the store the choices (it reads the chips' items and the
 * chosen filter's words from this element), and keep the filter on screen. WooCommerce hides it when the
 * products left all cost the same, which would take the choices away after a pick.
 *
 * @param string $block_content Rendered price filter.
 * @param array  $block         Parsed block.
 * @return string
 */
function sgs_price_choices_wrapper( $block_content, $block ) {
	if ( 'woocommerce/product-filter-price' !== ( $block['blockName'] ?? '' ) ) {
		return $block_content;
	}
	$rows = sgs_price_choices_within( $block['innerBlocks'] ?? array() );
	if ( array() === $rows ) {
		return $block_content;
	}
	$items = sgs_price_choice_items( $rows, sgs_price_choices_query() );
	$tags  = new \WP_HTML_Tag_Processor( (string) $block_content );
	if ( array() === $items || ! $tags->next_tag() ) {
		return $block_content;
	}
	$tags->remove_class( 'wc-block-product-filter--hidden' );
	$tags->remove_attribute( 'hidden' );
	$context = json_decode( (string) $tags->get_attribute( 'data-wp-context' ), true );
	$tags->set_attribute(
		'data-wp-context',
		(string) wp_json_encode(
			array_merge(
				is_array( $context ) ? $context : array(),
				array(
					'items'               => $items,
					/* translators: {{label}} is the chosen price choice's words. */
					'activeLabelTemplate' => __( 'Price', 'sgs-blocks' ) . ': {{label}}',
				)
			),
			JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP
		)
	);
	return $tags->get_updated_html();
}

/**
 * Keep the pence of the requested range on the chosen price filter. WooCommerce cuts it to whole numbers,
 * so a choice ending at 19.99 would read as ending at 19 and never show as chosen.
 *
 * @param array<int, array<string, mixed>> $items  Chosen filters.
 * @param array<string, mixed>             $params The request's filter parameters.
 * @return array<int, array<string, mixed>>
 */
function sgs_price_choices_selected( $items, $params ) {
	$min = sgs_price_choice_amount( $params['min_price'] ?? '' );
	$max = sgs_price_choice_amount( $params['max_price'] ?? '' );
	if ( false === strpos( $min . $max, '.' ) ) {
		return $items;
	}
	foreach ( $items as $index => $item ) {
		if ( 'price' === ( $item['type'] ?? '' ) ) {
			$items[ $index ]['value'] = $min . '|' . $max;
		}
	}
	return $items;
}
