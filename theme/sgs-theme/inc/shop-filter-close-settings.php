<?php
/**
 * The shop filter drawer's close button: the size of its icon and the thickness of its lines (Customizer > Shop
 * Filters). The theme draws the button (inc/shop-filters-first-paint.php::shop_filters_icon, the script's
 * sgs-shop-filters.js and templates/archive-product.html), always as a 20px icon with lines of 2; these two settings
 * replace both. Blank keeps them. sgs/nav-drawer offers the same two controls on its own close button
 * (`closeIconSize`, `closeIconStrokeWidth`).
 *
 * Printed as custom properties that assets/css/woocommerce.css reads (`.sgs-shop-filters__close svg`), so no element
 * carries an inline style.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * The settings: id => [ label, custom property, smallest value printed, largest value printed ].
 *
 * @return array<string,array{0:string,1:string,2:float,3:float}>
 */
function shop_filter_close_settings(): array {
	return array(
		'sgs_shop_filter_close_size'   => array( __( 'Filter drawer close icon size (px, blank for 20)', 'sgs-theme' ), '--sgs-filter-close-size', 12, 64 ),
		'sgs_shop_filter_close_stroke' => array( __( 'Filter drawer close icon line thickness (px on the icon\'s 24px grid, blank for 2)', 'sgs-theme' ), '--sgs-filter-close-stroke', 0.5, 6 ),
	);
}

/**
 * Register the controls in the existing Shop Filters section.
 *
 * @param \WP_Customize_Manager $wp_customize Customizer manager.
 * @return void
 */
function register_shop_filter_close_customizer_settings( \WP_Customize_Manager $wp_customize ): void {
	foreach ( shop_filter_close_settings() as $id => $spec ) {
		$wp_customize->add_setting(
			$id,
			array(
				'default'           => '',
				'sanitize_callback' => __NAMESPACE__ . '\sanitize_shop_filter_close_number',
			)
		);
		$wp_customize->add_control(
			$id,
			array(
				'section'     => 'sgs_shop_filters',
				'type'        => 'number',
				'label'       => $spec[0],
				'input_attrs' => array(
					'min'  => $spec[2],
					'max'  => $spec[3],
					'step' => 0.5,
				),
			)
		);
	}
}
add_action( 'customize_register', __NAMESPACE__ . '\register_shop_filter_close_customizer_settings' );

/**
 * A number to one decimal place, or blank.
 *
 * @param mixed $value Raw value.
 * @return string
 */
function sanitize_shop_filter_close_number( $value ): string {
	$value = trim( (string) $value );
	return '' === $value || ! is_numeric( $value ) ? '' : (string) round( abs( (float) $value ), 1 );
}

/**
 * The saved sizes as custom properties on the shop's stylesheet, each held between its smallest and largest value.
 *
 * @return void
 */
function output_shop_filter_close_style(): void {
	if ( ! wp_style_is( 'sgs-woocommerce', 'enqueued' ) ) {
		return;
	}

	$decls = array();
	foreach ( shop_filter_close_settings() as $id => $spec ) {
		$raw = trim( (string) get_theme_mod( $id, '' ) );
		if ( '' !== $raw && is_numeric( $raw ) ) {
			$decls[] = $spec[1] . ':' . max( $spec[2], min( $spec[3], round( abs( (float) $raw ), 1 ) ) ) . 'px';
		}
	}

	if ( $decls ) {
		wp_add_inline_style( 'sgs-woocommerce', ':root{' . implode( ';', $decls ) . '}' );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\output_shop_filter_close_style', 20 );
