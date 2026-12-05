<?php
/**
 * The look of the shop's toolbar and filter controls (Customizer > Shop Filters),
 * second set: the sort menu's text size, the Filter button's look and place, the
 * text of checkbox-list filters (a brand list), the chosen-filter chips and
 * whether they name their group ("Shape: Pilot" or "Pilot"), where they sit, and
 * the price slider's look. Emitted as custom properties and body classes that
 * assets/css/woocommerce.css reads, so no element carries an inline style; the
 * scripts' settings and the group-name switch live in inc/shop-chosen-filters.php.
 *
 * @package SGS\Theme
 */

namespace SGS\Theme;

defined( 'ABSPATH' ) || exit;

require_once __DIR__ . '/shop-block-settings.php';

/**
 * The choice controls: setting => [ label, [ value => label ], default ].
 *
 * @return array<string,array{0:string,1:array<string,string>,2:string}>
 */
function shop_controls_look_choices(): array {
	return array(
		'sgs_shop_toggle_look'  => array(
			__( 'Filter button look (below the drawer breakpoint)', 'sgs-theme' ),
			array(
				'filled'   => __( 'Filled, with an icon', 'sgs-theme' ),
				'outlined' => __( 'Outlined text in capitals ("FILTER")', 'sgs-theme' ),
			),
			'filled',
		),
		'sgs_shop_toggle_place' => array(
			__( 'Filter button place (below the drawer breakpoint)', 'sgs-theme' ),
			array(
				'row'     => __( 'Its own row above the products', 'sgs-theme' ),
				'toolbar' => __( 'In the toolbar, before the sort menu', 'sgs-theme' ),
			),
			'row',
		),
		'sgs_shop_active_look'  => array(
			__( 'Chosen filters look', 'sgs-theme' ),
			array(
				'theme' => __( 'Outlined chips and a Clear button', 'sgs-theme' ),
				'pills' => __( 'Filled pills', 'sgs-theme' ),
			),
			'theme',
		),
		'sgs_shop_active_place' => array(
			__( 'Chosen filters place', 'sgs-theme' ),
			array(
				'panel' => __( 'At the top of the filter panel', 'sgs-theme' ),
				'bar'   => __( 'In a row under the title, at every width', 'sgs-theme' ),
			),
			'panel',
		),
		'sgs_shop_price_look'   => array(
			__( 'Price slider look', 'sgs-theme' ),
			array(
				'theme' => __( 'Thick track with large handles', 'sgs-theme' ),
				'thin'  => __( 'Thin track with small round handles', 'sgs-theme' ),
			),
			'theme',
		),
	);
}

/**
 * The number controls: setting => label.
 *
 * @return array<string,string>
 */
function shop_controls_look_numbers(): array {
	return array(
		'sgs_shop_sort_size'          => __( 'Sort menu text size (px, blank for 15)', 'sgs-theme' ),
		'sgs_shop_filter_list_size'   => __( 'Text size of checkbox-list filters, e.g. brands (px, blank for the theme\'s small size)', 'sgs-theme' ),
		'sgs_shop_filter_list_row'    => __( 'Space above and below each checkbox-list option (px, blank for 2)', 'sgs-theme' ),
		'sgs_shop_filter_list_weight' => __( 'Weight of checkbox-list option text (100 to 900, blank for 400)', 'sgs-theme' ),
		'sgs_shop_filter_heading_size' => __( 'Filter panel heading size (px, blank for the theme large size)', 'sgs-theme' ),
		'sgs_shop_filter_count_size'  => __( 'Text size of checkbox-list option counts (px, blank for the theme small size)', 'sgs-theme' ),
		'sgs_shop_filter_box_size'    => __( 'Tick-box size of checkbox-list options (px, blank for 18, or the site-wide tick box size on a site that opted in to that look)', 'sgs-theme' ),
		'sgs_shop_filter_box_border'  => __( 'Tick-box border width of checkbox-list options (px, blank for 2; not used on a site that opted in to the site-wide tick box look)', 'sgs-theme' ),
	);
}

/**
 * The colour controls: setting => [ label, custom property ].
 *
 * @return array<string,array{0:string,1:string}>
 */
function shop_controls_look_colours(): array {
	return array(
		'sgs_shop_filter_list_hover'   => array( __( 'Checkbox-list option text colour on hover (blank for the text colour)', 'sgs-theme' ), '--sgs-filter-list-hover' ),
		'sgs_shop_filter_count_colour' => array( __( 'Checkbox-list option count colour (blank for the muted text colour)', 'sgs-theme' ), '--sgs-filter-count-colour' ),
	);
}

/**
 * Register the controls in the existing Shop Filters section.
 *
 * @param \WP_Customize_Manager $wp_customize Customizer manager.
 * @return void
 */
function register_shop_controls_look_settings( \WP_Customize_Manager $wp_customize ): void {
	foreach ( shop_controls_look_numbers() as $id => $label ) {
		$wp_customize->add_setting(
			$id,
			array(
				'default'           => '',
				'sanitize_callback' => __NAMESPACE__ . '\sanitize_shop_controls_look_number',
			)
		);
		$wp_customize->add_control(
			$id,
			array(
				'section' => 'sgs_shop_filters',
				'type'    => 'number',
				'label'   => $label,
			)
		);
	}
	foreach ( shop_controls_look_colours() as $id => $spec ) {
		$wp_customize->add_setting(
			$id,
			array(
				'default'           => '',
				'sanitize_callback' => 'sanitize_hex_color',
			)
		);
		$wp_customize->add_control(
			new \WP_Customize_Color_Control(
				$wp_customize,
				$id,
				array(
					'section' => 'sgs_shop_filters',
					'label'   => $spec[0],
				)
			)
		);
	}
	foreach ( shop_controls_look_choices() as $id => $spec ) {
		$wp_customize->add_setting(
			$id,
			array(
				'default'           => $spec[2],
				'sanitize_callback' => __NAMESPACE__ . '\sanitize_shop_controls_look_choice',
			)
		);
		$wp_customize->add_control(
			$id,
			array(
				'section' => 'sgs_shop_filters',
				'type'    => 'select',
				'label'   => $spec[0],
				'choices' => $spec[1],
			)
		);
	}
	$wp_customize->add_setting(
		'sgs_shop_active_prefix',
		array(
			'default'           => true,
			'sanitize_callback' => 'wp_validate_boolean',
		)
	);
	$wp_customize->add_control(
		'sgs_shop_active_prefix',
		array(
			'section' => 'sgs_shop_filters',
			'type'    => 'checkbox',
			'label'   => __( 'Chosen filters name their group ("Shape: Pilot"; off shows "Pilot")', 'sgs-theme' ),
		)
	);
	$wp_customize->add_setting(
		'sgs_shop_sticky_trigger',
		array(
			'default'           => true,
			'sanitize_callback' => 'wp_validate_boolean',
		)
	);
	$wp_customize->add_control(
		'sgs_shop_sticky_trigger',
		array(
			'section' => 'sgs_shop_filters',
			'type'    => 'checkbox',
			'label'   => __( 'Show a floating Filter button at the bottom of the screen once the shopper scrolls (below the drawer breakpoint)', 'sgs-theme' ),
		)
	);
}
add_action( 'customize_register', __NAMESPACE__ . '\register_shop_controls_look_settings', 22 );

/**
 * A number to one decimal place up to 900 (13.5px, a 500 weight), or blank.
 *
 * @param mixed $value Raw value.
 * @return string
 */
function sanitize_shop_controls_look_number( $value ): string {
	return '' === trim( (string) $value ) ? '' : (string) min( 900, round( abs( (float) $value ), 1 ) );
}

/**
 * A choice value from any of the choice controls, or '' (the control's default applies).
 *
 * @param mixed                 $value   Raw value.
 * @param \WP_Customize_Setting $setting The setting being saved.
 * @return string
 */
function sanitize_shop_controls_look_choice( $value, $setting ): string {
	$spec = shop_controls_look_choices()[ $setting->id ] ?? null;
	return $spec && isset( $spec[1][ $value ] ) ? (string) $value : ( $spec ? $spec[2] : '' );
}

/**
 * A choice setting's saved value, or its default.
 *
 * @param string $id Setting id.
 * @return string
 */
function shop_controls_look_value( string $id ): string {
	$spec  = shop_controls_look_choices()[ $id ];
	$value = (string) shop_block_setting( $id, $spec[2] );
	return isset( $spec[1][ $value ] ) ? $value : $spec[2];
}

/**
 * Sizes as custom properties on the shop's stylesheet.
 *
 * @return void
 */
function output_shop_controls_look_style(): void {
	if ( ! wp_style_is( 'sgs-woocommerce', 'enqueued' ) ) {
		return;
	}
	$vars  = array(
		'sgs_shop_sort_size'        => '--sgs-shop-sort-size',
		'sgs_shop_filter_list_size' => '--sgs-filter-list-size',
		'sgs_shop_filter_list_row'  => '--sgs-filter-list-row',
		'sgs_shop_filter_heading_size' => '--sgs-filter-heading-size',
		'sgs_shop_filter_count_size' => '--sgs-filter-count-size',
		'sgs_shop_filter_box_size'  => '--sgs-filter-box-size',
		'sgs_shop_filter_box_border' => '--sgs-filter-box-border',
	);
	// The smallest value each setting may print, so a typed 0 cannot hide the tick box or the text.
	$floors = array(
		'sgs_shop_filter_box_size'   => 10,
		'sgs_shop_filter_count_size' => 8,
	);
	$decls = array();
	foreach ( $vars as $id => $prop ) {
		$raw = trim( (string) get_theme_mod( $id, '' ) );
		if ( '' !== $raw ) {
			$decls[] = $prop . ':' . max( $floors[ $id ] ?? 0, min( 64, round( abs( (float) $raw ), 1 ) ) ) . 'px';
		}
	}
	foreach ( shop_controls_look_colours() as $id => $spec ) {
		$hex = sanitize_hex_color( (string) get_theme_mod( $id, '' ) );
		if ( $hex ) {
			$decls[] = $spec[1] . ':' . $hex;
		}
	}
	$weight = absint( get_theme_mod( 'sgs_shop_filter_list_weight', '' ) );
	if ( $weight >= 100 && $weight <= 900 ) {
		$decls[] = '--sgs-filter-list-weight:' . ( intdiv( $weight, 100 ) * 100 );
	}
	if ( $decls ) {
		wp_add_inline_style( 'sgs-woocommerce', ':root{' . implode( ';', $decls ) . '}' );
	}
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\output_shop_controls_look_style', 20 );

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
	// The filter list's hover colour applies only when it is set (woocommerce.css reads the class).
	// A hover colour set on the filter list block is a colour slug or a hex; the theme mod is a hex.
	$hover       = trim( (string) shop_block_setting( 'sgs_shop_filter_list_hover', '' ) );
	$block_hover = function_exists( '\SGS\Blocks\sgs_shop_setting' ) && null !== \SGS\Blocks\sgs_shop_setting( 'sgs_shop_filter_list_hover' );
	if ( '' !== $hover && ( $block_hover || sanitize_hex_color( $hover ) ) ) {
		$classes[] = 'sgs-shop-list-hover';
	}
	// No floating Filter button: the shop layout keeps no space for it on narrow screens.
	if ( ! wp_validate_boolean( shop_block_setting( 'sgs_shop_sticky_trigger', true ) ) ) {
		$classes[] = 'sgs-shop-no-sticky-trigger';
	}
	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\add_shop_controls_look_body_class' );
