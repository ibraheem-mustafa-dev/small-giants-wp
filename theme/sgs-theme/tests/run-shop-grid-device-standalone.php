<?php
/**
 * Standalone runner: the shop grid's settings per device (inc/shop-grid-device-settings.php, beside the
 * single-value settings in inc/shop-filters-layout-settings.php).
 *
 * - Unset, the new settings print nothing and add no body class, and the existing settings print exactly what they
 *   printed before the per-device settings existed (the golden strings below were read from that output).
 * - Tablet and mobile card minimum width cascade down from the desktop value (the existing `sgs_shop_card_min_width`
 *   keeps meaning "every device"); tablet and mobile gaps and the column count of each device print their own query.
 * - A column count prints a fixed `repeat(n, minmax(0, 1fr))` for its device range, a count set for a wider device
 *   carries down to a narrower one that has none, and a count of 2 or more adds `sgs-shop-cards-upright`.
 * - woocommerce.css reads the new mobile gap variables through the old ones and guards its one-card-a-row rules with
 *   the new body class as well as the old one.
 *
 * Run: php theme/sgs-theme/tests/run-shop-grid-device-standalone.php
 * Print: php theme/sgs-theme/tests/run-shop-grid-device-standalone.php --print '<json of theme mods>'
 *   writes the CSS the theme adds after woocommerce.css for those saved values; --classes writes the body classes
 *   the settings add (both used by tests/shop-grid-device.test.mjs).
 *
 * @package SGS\Theme
 */

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t_mods']       = array();
	$GLOBALS['t_inline_css'] = array();
	$GLOBALS['t_style_off']  = false;
	$GLOBALS['t_actions']    = array();
	function add_action( $hook, $fn, $priority = 10 ) {
		$GLOBALS['t_actions'][] = array( $hook, $fn, $priority );
	}
	function add_filter( ...$a ) {}
	function __( $text ) {
		return $text;
	}
	function absint( $v ) {
		return abs( (int) $v );
	}
	function wp_validate_boolean( $v ) {
		return filter_var( $v, FILTER_VALIDATE_BOOLEAN );
	}
	function get_theme_mod( $name, $default = false ) {
		return array_key_exists( $name, $GLOBALS['t_mods'] ) ? $GLOBALS['t_mods'][ $name ] : $default;
	}
	function wp_style_is( $h, $s ) {
		return 'sgs-woocommerce' === $h && ! $GLOBALS['t_style_off'];
	}
	function wp_add_inline_style( $h, $css ) {
		$GLOBALS['t_inline_css'][] = array( $h, $css );
	}
	class WP_Customize_Manager {
		public $settings = array();
		public $controls = array();
		public function add_setting( $id, $args = array() ) {
			$this->settings[ $id ] = $args;
		}
		public function add_control( $id, $args = array() ) {
			$this->controls[ $id ] = $args;
		}
	}
}

namespace SGS\Theme {
	$theme = dirname( __DIR__ );
	require $theme . '/inc/shop-filters-layout-settings.php';
	require $theme . '/inc/shop-grid-device-settings.php';

	/** Everything the two print functions add after woocommerce.css for these saved values, in print order. */
	$printed = static function ( array $mods ): string {
		$GLOBALS['t_mods']       = $mods;
		$GLOBALS['t_inline_css'] = array();
		output_shop_card_dimensions_style();
		output_shop_grid_device_style();
		return implode( '', array_map( static fn( $r ) => 'sgs-woocommerce' === $r[0] ? $r[1] : 'WRONG-HANDLE', $GLOBALS['t_inline_css'] ) );
	};
	$classes = static function ( array $mods ): array {
		$GLOBALS['t_mods'] = $mods;
		return add_shop_grid_device_body_class( add_shop_layout_body_classes( array() ) );
	};

	$argv = $_SERVER['argv'] ?? array();
	if ( isset( $argv[1] ) && '--print' === $argv[1] ) {
		echo $printed( json_decode( $argv[2] ?? '{}', true ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CLI test output.
		exit( 0 );
	}
	if ( isset( $argv[1] ) && '--classes' === $argv[1] ) {
		echo implode( ' ', $classes( json_decode( $argv[2] ?? '{}', true ) ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CLI test output.
		exit( 0 );
	}

	$pass  = 0;
	$fail  = 0;
	$check = static function ( bool $ok, string $label ) use ( &$pass, &$fail ): void {
		$ok ? $pass++ : $fail++;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	};
	$same  = static function ( $want, $got, string $label ) use ( $check ): void {
		$check( $want === $got, $label . ( $want === $got ? '' : "\n  want: " . json_encode( $want ) . "\n  got:  " . json_encode( $got ) ) );
	};

	// 1. Unset: nothing new is printed or classed.
	$same( '', $printed( array() ), 'nothing saved: nothing printed' );
	$same( array(), $classes( array() ), 'nothing saved: no body class' );

	// 2. The existing single values print exactly as before, and nothing is added beside them.
	$same( ':root{--sgs-shop-card-min-setting:300px;}', $printed( array( 'sgs_shop_card_min_width' => '300' ) ), 'card minimum only: the old output' );
	$same(
		':root{--sgs-shop-card-min-setting:300px;--sgs-shop-col-gap-setting:30px;--sgs-shop-row-gap-setting:20px;}',
		$printed(
			array(
				'sgs_shop_card_min_width' => '300',
				'sgs_shop_col_gap'        => '30',
				'sgs_shop_row_gap'        => '20',
			)
		),
		'all three single values: the old output, no media block added'
	);
	$same( ':root{--sgs-shop-col-gap-setting:0px;}', $printed( array( 'sgs_shop_col_gap' => '0' ) ), 'a saved 0 gap still prints 0px, as before' );
	$same( array( 'sgs-shop-narrow-grid' ), $classes( array( 'sgs_shop_narrow_layout' => 'grid' ) ), 'the narrow-grid setting adds only its own class' );
	$same( ':root{--sgs-shop-card-min-setting:300px;}', $printed( array( 'sgs_shop_card_min_width' => '300', 'sgs_shop_card_min_width_tablet' => '', 'sgs_shop_columns' => '', 'sgs_shop_columns_mobile' => '0' ) ), 'blank and zero per-device values print nothing' );

	// 3. Card minimum per device cascades down.
	$same(
		':root{--sgs-shop-card-min-setting:250px;}@media (max-width:1023.98px){:root{--sgs-shop-card-min-setting:200px}}@media (max-width:767.98px){:root{--sgs-shop-card-min-setting:150px}}',
		$printed(
			array(
				'sgs_shop_card_min_width'        => '250',
				'sgs_shop_card_min_width_tablet' => '200',
				'sgs_shop_card_min_width_mobile' => '150',
			)
		),
		'card minimum per device: desktop on :root, tablet from 1023.98px down, mobile from 767.98px down'
	);
	$same( '@media (max-width:767.98px){:root{--sgs-shop-card-min-setting:150px}}', $printed( array( 'sgs_shop_card_min_width_mobile' => '150' ) ), 'a mobile minimum alone prints one query' );
	$same( '', $printed( array( 'sgs_shop_card_min_width_tablet' => '90' ) ), 'a tablet minimum below the 120px floor prints nothing' );
	$same( '', $printed( array( 'sgs_shop_card_min_width_mobile' => '600' ) ), 'a mobile minimum above 480px prints nothing' );

	// 4. Gaps per device: tablet only between 768 and 1023.98 (mobile keeps its own), mobile on its own variables.
	$same(
		'@media (min-width:768px) and (max-width:1023.98px){:root{--sgs-shop-col-gap-setting:22px;--sgs-shop-row-gap-setting:30px}}@media (max-width:767.98px){:root{--sgs-shop-col-gap-mobile-setting:14px;--sgs-shop-row-gap-mobile-setting:20px}}',
		$printed(
			array(
				'sgs_shop_col_gap_tablet' => '22',
				'sgs_shop_row_gap_tablet' => '30',
				'sgs_shop_col_gap_mobile' => '14',
				'sgs_shop_row_gap_mobile' => '20',
			)
		),
		'gaps per device'
	);
	$same( '@media (max-width:767.98px){:root{--sgs-shop-col-gap-mobile-setting:0px}}', $printed( array( 'sgs_shop_col_gap_mobile' => '0' ) ), 'a mobile column gap of 0 prints 0px' );
	$same( '', $printed( array( 'sgs_shop_row_gap_tablet' => '70' ) ), 'a tablet gap above 64px prints nothing' );

	// 5. Column counts: fixed per device, carried down to a narrower device with none.
	$grid = ':root body .sgs-shop-layout .wc-block-product-template';
	$same(
		"@media (min-width:1024px){{$grid}{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (min-width:768px) and (max-width:1023.98px){{$grid}{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (max-width:767.98px){{$grid}{grid-template-columns:repeat(2,minmax(0,1fr))}}",
		$printed(
			array(
				'sgs_shop_columns'        => '3',
				'sgs_shop_columns_tablet' => '3',
				'sgs_shop_columns_mobile' => '2',
			)
		),
		'a count for each device prints one query each'
	);
	$same(
		"@media (min-width:1024px){{$grid}{grid-template-columns:repeat(4,minmax(0,1fr))}}@media (min-width:768px) and (max-width:1023.98px){{$grid}{grid-template-columns:repeat(4,minmax(0,1fr))}}@media (max-width:767.98px){{$grid}{grid-template-columns:repeat(4,minmax(0,1fr))}}",
		$printed( array( 'sgs_shop_columns' => '4' ) ),
		'a desktop count alone carries down to tablet and mobile'
	);
	$same(
		"@media (min-width:768px) and (max-width:1023.98px){{$grid}{grid-template-columns:repeat(3,minmax(0,1fr))}}@media (max-width:767.98px){{$grid}{grid-template-columns:repeat(3,minmax(0,1fr))}}",
		$printed( array( 'sgs_shop_columns_tablet' => '3' ) ),
		'a tablet count alone leaves desktop on its own rules and carries down to mobile'
	);
	$same( "@media (max-width:767.98px){{$grid}{grid-template-columns:repeat(1,minmax(0,1fr))}}", $printed( array( 'sgs_shop_columns_mobile' => '1' ) ), 'a mobile count alone prints the mobile query only' );
	$same( '', $printed( array( 'sgs_shop_columns' => '40' ) ), 'a saved count above 12 prints nothing (the sanitiser caps it at 12 when it is saved)' );

	// 6. The upright-card class: a count of 2 or more at any device.
	$same( array( 'sgs-shop-cards-upright' ), $classes( array( 'sgs_shop_columns_mobile' => '2' ) ), 'a mobile count of 2: upright cards' );
	$same( array( 'sgs-shop-cards-upright' ), $classes( array( 'sgs_shop_columns' => '3' ) ), 'a desktop count of 3: upright cards' );
	$same( array(), $classes( array( 'sgs_shop_columns_mobile' => '1', 'sgs_shop_card_min_width_mobile' => '150' ) ), 'a count of 1 and a minimum width add no class' );

	// 7. Sanitisers.
	$same( '', sanitize_shop_columns( '' ), 'columns: blank stays blank' );
	$same( '', sanitize_shop_columns( '0' ), 'columns: 0 is blank (auto-fill)' );
	$same( '', sanitize_shop_columns( 'abc' ), 'columns: text is blank' );
	$same( '3', sanitize_shop_columns( '3.4' ), 'columns: a decimal rounds to a whole number' );
	$same( '12', sanitize_shop_columns( '99' ), 'columns: capped at 12' );

	// 8. The Customizer controls: nine new number controls in the Shop Filters section, blank by default.
	$manager = new \WP_Customize_Manager();
	register_shop_grid_device_customizer_settings( $manager );
	$ids = array(
		'sgs_shop_columns', 'sgs_shop_columns_tablet', 'sgs_shop_columns_mobile',
		'sgs_shop_card_min_width_tablet', 'sgs_shop_card_min_width_mobile',
		'sgs_shop_col_gap_tablet', 'sgs_shop_col_gap_mobile', 'sgs_shop_row_gap_tablet', 'sgs_shop_row_gap_mobile',
	);
	$same( $ids, array_keys( $manager->controls ), 'the nine controls are registered' );
	$check( array() === array_filter( $manager->settings, static fn( $s ) => '' !== $s['default'] ), 'every new setting is blank by default' );
	$check( array() === array_filter( $manager->controls, static fn( $c ) => 'sgs_shop_filters' !== $c['section'] || 'number' !== $c['type'] ), 'every control is a number in the Shop Filters section' );
	$check( in_array( array( 'customize_register', __NAMESPACE__ . '\register_shop_grid_device_customizer_settings', 10 ), $GLOBALS['t_actions'], true ), 'the controls are hooked to customize_register' );

	// 9. woocommerce.css.
	$css = (string) file_get_contents( $theme . '/assets/css/woocommerce.css' );
	$check( str_contains( $css, '--sgs-shop-col-gap: var(--sgs-shop-col-gap-mobile-setting, var(--sgs-shop-gap-phone-setting, 16px));' ), 'css: the mobile column gap reads the mobile setting, then the phone gap, then 16px' );
	$check( str_contains( $css, 'row-gap: var(--sgs-shop-row-gap-mobile-setting, var(--sgs-shop-gap-phone-setting, var(--sgs-shop-row-gap-setting, 24px)));' ), 'css: the mobile row gap reads the mobile setting, then the phone gap, then the row gap, then 24px' );
	$same( 0, substr_count( $css, ':where(body:not(.sgs-shop-narrow-grid))' ), 'css: no one-card-a-row rule is guarded by the narrow-grid class alone' );
	$check( substr_count( $css, ':where(body:not(.sgs-shop-narrow-grid, .sgs-shop-cards-upright))' ) >= 15, 'css: the one-card-a-row rules are guarded by both classes: ' . substr_count( $css, ':where(body:not(.sgs-shop-narrow-grid, .sgs-shop-cards-upright))' ) );

	echo "\n$pass passed, $fail failed\n";
	exit( $fail ? 1 : 0 );
}
