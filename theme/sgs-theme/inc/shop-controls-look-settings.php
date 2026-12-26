<?php
/**
 * The look of the shop's toolbar and filter controls, second set: the Filter button's
 * look, the chosen-filter chips' look and place, and the price slider's look. They are
 * attributes of the shop template's blocks, read through `shop_block_setting()`, and
 * emitted as body classes that assets/css/woocommerce.css reads, so no element carries
 * an inline style. The sizes, weights and colours of the sort menu, the checkbox lists and
 * the filter heading are painted by their owner blocks (the sgs-blocks plugin,
 * includes/woocommerce/shop-settings/css.php); the scripts' settings and the group-name
 * switch live in inc/shop-chosen-filters.php.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/shop-block-settings.php';

/**
 * The choice settings: setting => [ allowed values, default ].
 *
 * @return array<string,array{0:string[],1:string}>
 */
function shop_controls_look_choices(): array {
	return array(
		'sgs_shop_toggle_look'  => array( array( 'filled', 'outlined' ), 'filled' ),
		'sgs_shop_toggle_place' => array( array( 'row', 'toolbar' ), 'row' ),
		'sgs_shop_active_look'  => array( array( 'theme', 'pills' ), 'theme' ),
		'sgs_shop_active_place' => array( array( 'panel', 'bar' ), 'panel' ),
		'sgs_shop_price_look'   => array( array( 'theme', 'thin', 'thin-max' ), 'theme' ),
	);
}

/**
 * A choice setting's saved value, or its default.
 *
 * @param string $id Setting id.
 * @return string
 */
function shop_controls_look_value( string $id ): string {
	$spec  = shop_controls_look_choices()[ $id ];
	$value = (string) shop_block_setting( $id, $spec[1] );
	return in_array( $value, $spec[0], true ) ? $value : $spec[1];
}

/**
 * `sgs-shop-toggle-outlined`, `sgs-shop-active-pills`, `sgs-shop-price-thin`, `sgs-shop-active-bar` and
 * `sgs-shop-no-sticky-trigger` on <body>.
 *
 * @param string[] $classes Body classes.
 * @return string[]
 */
function add_shop_controls_look_body_class( array $classes ): array {
	$map = array(
		'sgs_shop_toggle_look'  => array( 'outlined', 'sgs-shop-toggle-outlined' ),
		'sgs_shop_active_look'  => array( 'pills', 'sgs-shop-active-pills' ),
		'sgs_shop_price_look'   => array( 'thin', 'sgs-shop-price-thin' ),
		'sgs_shop_active_place' => array( 'bar', 'sgs-shop-active-bar' ),
	);
	foreach ( $map as $id => $on ) {
		$value = shop_controls_look_value( $id );
		if ( $value === $on[0] ) {
			$classes[] = $on[1];
		}
	}
	// The one-handle price slider is the thin slider with its lowest-price handle hidden.
	if ( 'thin-max' === shop_controls_look_value( 'sgs_shop_price_look' ) ) {
		array_push( $classes, 'sgs-shop-price-thin', 'sgs-shop-price-max' );
	}
	// The filter list's hover colour applies only when the filter list block sets it (woocommerce.css reads the class).
	if ( '' !== trim( (string) shop_block_setting( 'sgs_shop_filter_list_hover', '' ) ) ) {
		$classes[] = 'sgs-shop-list-hover';
	}
	// No floating Filter button: the shop layout keeps no space for it on narrow screens.
	if ( ! wp_validate_boolean( shop_block_setting( 'sgs_shop_sticky_trigger', true ) ) ) {
		$classes[] = 'sgs-shop-no-sticky-trigger';
	}
	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\add_shop_controls_look_body_class' );
