<?php
/**
 * SGS Shop Filters: the product grid's settings per device. Sibling to shop-filters-layout-settings.php, which holds
 * the single-value settings these extend (`sgs_shop_card_min_width`, `sgs_shop_col_gap`, `sgs_shop_row_gap`), and
 * required from functions.php after it.
 *
 * The devices are the framework's three tiers: desktop from 1024px, tablet 768px to 1023.98px, mobile below 768px.
 * Every setting here is blank by default and a blank one prints nothing, so a site that sets none renders exactly what
 * it rendered before they existed.
 *
 * - Card minimum width: the existing setting is the desktop value and, as before, every smaller device's too; a tablet
 *   or mobile value replaces it from its width down (tablet carries down to mobile).
 * - Column gap and row gap: the existing settings hold the desktop value and the tablet's (as before, mobile has its
 *   own: `sgs_shop_gap_phone`, else 16px across and the row gap down); a tablet value replaces them between 768px and
 *   1023.98px, a mobile value replaces the phone gap below 768px.
 * - Column count: a number fixes the grid at that many equal columns on its device (`repeat(n, minmax(0, 1fr))`),
 *   blank keeps the auto-fill grid and, at 1280px of container, `sgs_shop_columns_wide`. A count set for a wider
 *   device carries down to a narrower one with none. A count of 2 or more also adds the body class
 *   `sgs-shop-cards-upright`, which keeps product cards upright (never the one-a-row strip) in a narrow grid, as
 *   `sgs_shop_narrow_layout` = grid does.
 *
 * Printed as custom properties and media queries after woocommerce.css, never as inline style on an element.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

/**
 * The per-device settings: setting id => [ kind, device, label, description ]. Kind is 'min' (card minimum width),
 * 'col_gap', 'row_gap' or 'columns'.
 *
 * @return array<string,array{0:string,1:string,2:string,3:string}>
 */
function shop_grid_device_settings(): array {
	return array(
		'sgs_shop_columns'              => array( 'columns', 'desktop', __( 'Product columns on desktop (1024px and wider)', 'sgs-theme' ), __( 'A whole number fixes the grid at that many equal columns. Leave blank for the automatic grid, which fits as many cards of the minimum width as the row holds. A number set here also applies to tablet and mobile unless they set their own.', 'sgs-theme' ) ),
		'sgs_shop_columns_tablet'       => array( 'columns', 'tablet', __( 'Product columns on tablet (768px to 1023px)', 'sgs-theme' ), __( 'A whole number fixes the grid at that many equal columns from 768px to 1023px. Leave blank to follow desktop. Carries down to mobile unless mobile sets its own.', 'sgs-theme' ) ),
		'sgs_shop_columns_mobile'       => array( 'columns', 'mobile', __( 'Product columns on mobile (below 768px)', 'sgs-theme' ), __( 'A whole number fixes the grid at that many equal columns below 768px. Two or more keep the product cards upright. Leave blank to follow tablet.', 'sgs-theme' ) ),
		'sgs_shop_card_min_width_tablet' => array( 'min', 'tablet', __( 'Product card minimum width on tablet (px)', 'sgs-theme' ), __( 'The smallest a card shrinks to on screens up to 1023px wide before the row wraps to fewer columns (120 to 480). Leave blank to use the desktop minimum above. Carries down to mobile unless mobile sets its own.', 'sgs-theme' ) ),
		'sgs_shop_card_min_width_mobile' => array( 'min', 'mobile', __( 'Product card minimum width on mobile (px)', 'sgs-theme' ), __( 'The smallest a card shrinks to below 768px before the row wraps to fewer columns (120 to 480). Leave blank to follow tablet.', 'sgs-theme' ) ),
		'sgs_shop_col_gap_tablet'       => array( 'col_gap', 'tablet', __( 'Gap between product cards on tablet (px)', 'sgs-theme' ), __( 'Space between cards from 768px to 1023px (0 to 64). Leave blank to use the desktop gap.', 'sgs-theme' ) ),
		'sgs_shop_col_gap_mobile'       => array( 'col_gap', 'mobile', __( 'Gap between product cards on mobile (px)', 'sgs-theme' ), __( 'Space between cards below 768px (0 to 64). Leave blank for the phone gap above, or 16px.', 'sgs-theme' ) ),
		'sgs_shop_row_gap_tablet'       => array( 'row_gap', 'tablet', __( 'Gap between product rows on tablet (px)', 'sgs-theme' ), __( 'Space between rows of cards from 768px to 1023px (0 to 64). Leave blank to use the desktop row gap.', 'sgs-theme' ) ),
		'sgs_shop_row_gap_mobile'       => array( 'row_gap', 'mobile', __( 'Gap between product rows on mobile (px)', 'sgs-theme' ), __( 'Space between rows of cards below 768px (0 to 64). Leave blank for the phone gap above, the row gap, or 24px.', 'sgs-theme' ) ),
	);
}

/**
 * Register the controls under the existing "Shop Filters" Customizer section.
 *
 * @param \WP_Customize_Manager $wp_customize Customizer manager instance.
 * @return void
 */
function register_shop_grid_device_customizer_settings( \WP_Customize_Manager $wp_customize ): void {
	$ranges = array(
		'columns' => array( 1, 12 ),
		'min'     => array( 120, 480 ),
		'col_gap' => array( 0, 64 ),
		'row_gap' => array( 0, 64 ),
	);
	foreach ( shop_grid_device_settings() as $id => $spec ) {
		$wp_customize->add_setting(
			$id,
			array(
				'default'           => '',
				'sanitize_callback' => 'columns' === $spec[0] ? __NAMESPACE__ . '\sanitize_shop_columns' : ( 'min' === $spec[0] ? __NAMESPACE__ . '\sanitize_shop_card_min_width' : __NAMESPACE__ . '\sanitize_shop_col_gap' ),
			)
		);
		$wp_customize->add_control(
			$id,
			array(
				'section'     => 'sgs_shop_filters',
				'type'        => 'number',
				'label'       => $spec[2],
				'description' => $spec[3],
				'input_attrs' => array(
					'min'  => $ranges[ $spec[0] ][0],
					'max'  => $ranges[ $spec[0] ][1],
					'step' => 1,
				),
			)
		);
	}
}
add_action( 'customize_register', __NAMESPACE__ . '\register_shop_grid_device_customizer_settings' );

/**
 * Sanitise a column count: blank, or a whole number from 1 to 12 (0 and text are blank, the automatic grid).
 *
 * @param mixed $value Raw control value.
 * @return string Empty string, or an integer string between 1 and 12.
 */
function sanitize_shop_columns( $value ): string {
	$value = trim( (string) $value );
	if ( '' === $value || ! is_numeric( $value ) ) {
		return '';
	}

	$int = (int) round( (float) $value );
	if ( $int < 1 ) {
		return '';
	}

	return (string) min( 12, $int );
}

/**
 * A saved per-device number inside its range, or null (blank, not a number, or out of range: nothing is printed).
 *
 * @param string $id  Setting id.
 * @param int    $min Smallest value printed.
 * @param int    $max Largest value printed.
 * @return int|null
 */
function shop_grid_device_value( string $id, int $min, int $max ): ?int {
	$raw = trim( (string) get_theme_mod( $id, '' ) );
	if ( '' === $raw || ! is_numeric( $raw ) ) {
		return null;
	}
	$int = (int) round( (float) $raw );
	return $int >= $min && $int <= $max ? $int : null;
}

/**
 * The column count each device shows: its own count, else the next wider device's. Null: the automatic grid.
 *
 * @return array{desktop:?int,tablet:?int,mobile:?int}
 */
function shop_grid_device_columns(): array {
	$desktop = shop_grid_device_value( 'sgs_shop_columns', 1, 12 );
	$tablet  = shop_grid_device_value( 'sgs_shop_columns_tablet', 1, 12 ) ?? $desktop;
	$mobile  = shop_grid_device_value( 'sgs_shop_columns_mobile', 1, 12 ) ?? $tablet;
	return array(
		'desktop' => $desktop,
		'tablet'  => $tablet,
		'mobile'  => $mobile,
	);
}

/**
 * The CSS for the tablet and mobile values and the column counts, or '' when none is set.
 *
 * @return string
 */
function shop_grid_device_css(): string {
	$tablet_range = '@media (min-width:768px) and (max-width:1023.98px)';
	$mobile_range = '@media (max-width:767.98px)';
	$css          = '';

	// Card minimum width: max-width queries, so a tablet value carries down to mobile.
	$min_tablet = shop_grid_device_value( 'sgs_shop_card_min_width_tablet', 120, 480 );
	if ( null !== $min_tablet ) {
		$css .= sprintf( '@media (max-width:1023.98px){:root{--sgs-shop-card-min-setting:%dpx}}', $min_tablet );
	}
	$min_mobile = shop_grid_device_value( 'sgs_shop_card_min_width_mobile', 120, 480 );
	if ( null !== $min_mobile ) {
		$css .= sprintf( '%s{:root{--sgs-shop-card-min-setting:%dpx}}', $mobile_range, $min_mobile );
	}

	// Gaps: tablet replaces the desktop variables between 768px and 1023.98px only, mobile has its own variables.
	$tablet_decls = array();
	foreach ( array(
		'sgs_shop_col_gap_tablet' => '--sgs-shop-col-gap-setting',
		'sgs_shop_row_gap_tablet' => '--sgs-shop-row-gap-setting',
	) as $id => $prop ) {
		$gap = shop_grid_device_value( $id, 0, 64 );
		if ( null !== $gap ) {
			$tablet_decls[] = sprintf( '%s:%dpx', $prop, $gap );
		}
	}
	if ( $tablet_decls ) {
		$css .= sprintf( '%s{:root{%s}}', $tablet_range, implode( ';', $tablet_decls ) );
	}
	$mobile_decls = array();
	foreach ( array(
		'sgs_shop_col_gap_mobile' => '--sgs-shop-col-gap-mobile-setting',
		'sgs_shop_row_gap_mobile' => '--sgs-shop-row-gap-mobile-setting',
	) as $id => $prop ) {
		$gap = shop_grid_device_value( $id, 0, 64 );
		if ( null !== $gap ) {
			$mobile_decls[] = sprintf( '%s:%dpx', $prop, $gap );
		}
	}
	if ( $mobile_decls ) {
		$css .= sprintf( '%s{:root{%s}}', $mobile_range, implode( ';', $mobile_decls ) );
	}

	// Column counts. The selector outweighs the narrow-grid rule and the wide container rule in woocommerce.css.
	$selector = ':root body .sgs-shop-layout .wc-block-product-template';
	$ranges   = array(
		'desktop' => '@media (min-width:1024px)',
		'tablet'  => $tablet_range,
		'mobile'  => $mobile_range,
	);
	foreach ( shop_grid_device_columns() as $device => $count ) {
		if ( null !== $count ) {
			$css .= sprintf( '%s{%s{grid-template-columns:repeat(%d,minmax(0,1fr))}}', $ranges[ $device ], $selector, $count );
		}
	}

	return $css;
}

/**
 * Print the per-device CSS after woocommerce.css (and after the single-value variables, which print at priority 20).
 *
 * @return void
 */
function output_shop_grid_device_style(): void {
	if ( ! wp_style_is( 'sgs-woocommerce', 'enqueued' ) ) {
		return;
	}

	$css = shop_grid_device_css();
	if ( '' !== $css ) {
		wp_add_inline_style( 'sgs-woocommerce', $css );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\output_shop_grid_device_style', 21 );

/**
 * `sgs-shop-cards-upright` on <body> when any device is set to two or more columns: woocommerce.css then keeps the
 * product cards upright where a narrow grid would otherwise turn each into a one-a-row strip.
 *
 * @param string[] $classes Existing body classes.
 * @return string[] Filtered body classes.
 */
function add_shop_grid_device_body_class( array $classes ): array {
	// A column count of 2 or more on the shop template's product list block (the plugin's shop settings) keeps them upright too.
	if ( function_exists( '\SGS\Blocks\sgs_shop_columns_upright' ) && \SGS\Blocks\sgs_shop_columns_upright() ) {
		$classes[] = 'sgs-shop-cards-upright';
		return $classes;
	}
	foreach ( shop_grid_device_columns() as $count ) {
		if ( null !== $count && $count >= 2 ) {
			$classes[] = 'sgs-shop-cards-upright';
			break;
		}
	}

	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\add_shop_grid_device_body_class' );
