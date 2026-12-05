<?php
/**
 * Standalone runner: the shop settings that moved onto the shop template's blocks (the sgs-blocks plugin,
 * includes/woocommerce/shop-settings/), as the theme reads and paints them.
 *
 * - Block first, theme mod second (inc/shop-block-settings.php): with the template carrying none of the attributes every reader
 *   answers what it answered before (the unset cases below match the readers' own defaults); a block attribute wins over a saved
 *   theme mod, in the shape the reader expects (a body class, a drawer width, the sort menu's lines, the labels).
 * - The block's scoped CSS (the plugin's builders) is what tests/shop-block-settings.test.mjs paints in Chromium:
 *   `--print <block> <json attributes>` writes it with the scope class `sgs-shop-set-test`.
 *
 * Run: php theme/sgs-theme/tests/run-shop-block-settings-standalone.php
 * Print: php theme/sgs-theme/tests/run-shop-block-settings-standalone.php --print woocommerce/product-template '{"sgsShopGridGap":{"desktop":"30px"}}'
 *
 * @package SGS\Theme
 */

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t_mods']  = array();
	$GLOBALS['t_block'] = array();
	function add_action( ...$a ) {}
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
	function sanitize_hex_color( $c ) {
		return preg_match( '/^#[0-9a-f]{6}$/i', (string) $c ) ? $c : null;
	}
	function esc_attr( $v ) {
		return htmlspecialchars( (string) $v, ENT_QUOTES );
	}
	function wp_strip_all_tags( $text ) {
		return trim( strip_tags( (string) $text ) );
	}
}

namespace SGS\Blocks {
	/** The plugin's read, replaced by the saved template of the test: setting id => value. */
	function sgs_shop_setting( string $id ) {
		return array_key_exists( $id, $GLOBALS['t_block'] ) ? $GLOBALS['t_block'][ $id ] : null;
	}
	function sgs_shop_columns_upright(): bool {
		return ! empty( $GLOBALS['t_block']['_upright'] );
	}
}

namespace SGS\Theme {
	$theme = dirname( __DIR__ );
	require $theme . '/inc/shop-filters-layout-settings.php';
	require $theme . '/inc/shop-grid-device-settings.php';
	require $theme . '/inc/shop-filter-look-settings.php';
	require $theme . '/inc/shop-controls-look-settings.php';
	require $theme . '/inc/shop-filters-drawer-css.php';
	require $theme . '/inc/shop-toolbar-settings.php';

	$argv = $_SERVER['argv'] ?? array();
	if ( isset( $argv[1] ) && '--print' === $argv[1] ) {
		// The plugin's own builders, loaded the way its unit tests load them.
		require_once dirname( $theme, 2 ) . '/plugins/sgs-blocks/includes/woocommerce/shop-settings/css.php';
		echo \SGS\Blocks\sgs_shop_set_css( (string) ( $argv[2] ?? '' ), json_decode( $argv[3] ?? '{}', true ), 'sgs-shop-set-test' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CLI test output.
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
	$read  = static function ( array $mods, array $block, callable $fn ) {
		$GLOBALS['t_mods']  = $mods;
		$GLOBALS['t_block'] = $block;
		return $fn();
	};
	$classes = static function ( array $mods, array $block ) use ( $read ): array {
		return $read(
			$mods,
			$block,
			static function (): array {
				return add_shop_controls_look_body_class( add_shop_filter_look_body_class( add_shop_grid_device_body_class( add_shop_layout_body_classes( array() ) ) ) );
			}
		);
	};

	// 1. Unset: the readers answer what they answered before the settings moved.
	$same( array(), $classes( array(), array() ), 'nothing on the blocks, nothing saved: no body class' );
	$same( 768, $read( array(), array(), 'SGS\Theme\shop_filter_drawer_breakpoint' ), 'the drawer breakpoint is 768' );
	$same( array( 'sgs-shop-narrow-grid', 'sgs-shop-drawer-caps' ), $classes( array( 'sgs_shop_narrow_layout' => 'grid', 'sgs_shop_drawer_caps' => true ), array() ), 'saved theme mods still class the body when the blocks carry nothing' );
	$same( 1100, $read( array( 'sgs_shop_filter_drawer_breakpoint' => 1100 ), array(), 'SGS\Theme\shop_filter_drawer_breakpoint' ), 'a saved drawer breakpoint is still read' );

	// 2. The blocks win over a saved theme mod, in the reader's shape.
	$same( 1024, $read( array( 'sgs_shop_filter_drawer_breakpoint' => 1100 ), array( 'sgs_shop_filter_drawer_breakpoint' => 1024 ), 'SGS\Theme\shop_filter_drawer_breakpoint' ), 'the block drawer width beats the theme mod' );
	$same( array( 'sgs-shop-narrow-grid' ), $classes( array(), array( 'sgs_shop_narrow_layout' => 'grid' ) ), 'a block narrow layout classes the body' );
	$same( array(), $classes( array( 'sgs_shop_narrow_layout' => 'grid' ), array( 'sgs_shop_narrow_layout' => 'rows' ) ), 'a block that says rows beats a theme mod that said grid' );
	$same( array( 'sgs-shop-filters-plain', 'sgs-shop-filters-no-desktop-heading' ), $classes( array(), array( 'sgs_shop_filter_panel_style' => 'plain', 'sgs_shop_filter_desktop_heading' => false ) ), 'panel style and the hidden desktop heading class the body' );
	$same( array( 'sgs-shop-cards-upright' ), $classes( array(), array( '_upright' => true ) ), 'a column count of 2 or more on the product list keeps the cards upright' );
	$same( array( 'sgs-shop-sort-joined', 'sgs-shop-drawer-caps' ), $classes( array(), array( 'sgs_shop_sort_arrow' => 'joined', 'sgs_shop_drawer_caps' => true ) ), 'sort arrow and drawer capitals class the body' );
	$same(
		array( 'sgs-shop-toggle-outlined', 'sgs-shop-active-pills', 'sgs-shop-price-thin', 'sgs-shop-active-bar', 'sgs-shop-list-hover', 'sgs-shop-no-sticky-trigger' ),
		$classes(
			array(),
			array(
				'sgs_shop_toggle_look'        => 'outlined',
				'sgs_shop_active_look'        => 'pills',
				'sgs_shop_price_look'         => 'thin',
				'sgs_shop_active_place'       => 'bar',
				'sgs_shop_filter_list_hover'  => 'primary',
				'sgs_shop_sticky_trigger'     => false,
			)
		),
		'the filter button, chosen filters, price slider, list hover and phone trigger classes come from the blocks'
	);
	$same( array(), $classes( array(), array( 'sgs_shop_filter_list_hover' => '' ) ), 'an empty hover colour classes nothing' );

	// 3. The sort menu's lines and the result count's words come from the blocks.
	$same( 'Hello %d', $read( array(), array( 'sgs_shop_count_label' => 'Hello %d' ), static fn() => trim( (string) shop_block_setting( 'sgs_shop_count_label', '' ) ) ), 'the count words come from the block' );
	$same( "price|Cheapest\ndate|Newest", $read( array( 'sgs_shop_sort_menu' => 'old|Old' ), array( 'sgs_shop_sort_menu' => "price|Cheapest\ndate|Newest" ), static fn() => shop_block_setting( 'sgs_shop_sort_menu', '' ) ), 'the sort menu lines come from the block' );
	$same( 'old|Old', $read( array( 'sgs_shop_sort_menu' => 'old|Old' ), array(), static fn() => shop_block_setting( 'sgs_shop_sort_menu', '' ) ), 'with no block menu the saved lines are read' );

	echo "\n$pass passed, $fail failed\n";
	exit( $fail ? 1 : 0 );
}
