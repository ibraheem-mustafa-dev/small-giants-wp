<?php
/**
 * Standalone runner: the shop settings that moved onto the shop template's blocks (the sgs-blocks plugin,
 * includes/woocommerce/shop-settings/), as the theme reads and paints them.
 *
 * - The block's value, else the reader's default (inc/shop-block-settings.php): with the template carrying none of the
 *   attributes every reader answers its own default (the unset cases below); a block attribute is read in the shape the reader
 *   expects (a body class, a drawer width, the sort menu's lines, the labels). A saved theme mod is never read: the stand-in
 *   `get_theme_mod()` below answers a marker value, and no reader may return it.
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
	$GLOBALS['t_hooks_customize'] = array();
	function add_action( $hook, ...$a ) {
		if ( 'customize_register' === $hook ) {
			$GLOBALS['t_hooks_customize'][] = $a;
		}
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
	/** A trap: no shop reader may call it. It answers whatever the test saved as a theme mod. */
	function get_theme_mod( $name, $default = false ) {
		return array_key_exists( $name, $GLOBALS['t_mods'] ) ? $GLOBALS['t_mods'][ $name ] : $default;
	}
	function esc_html( $v ) {
		return htmlspecialchars( (string) $v, ENT_QUOTES );
	}
	/** The loop total and the page kind the count line is read against. */
	function wc_get_loop_prop( $name ) {
		return 'total' === $name ? ( $GLOBALS['t_total'] ?? 0 ) : null;
	}
	function is_shop() {
		return ! empty( $GLOBALS['t_shop'] );
	}
	function is_product_taxonomy() {
		return false;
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
	require $theme . '/inc/shop-block-settings.php';
	require $theme . '/inc/shop-filters-layout-settings.php';
	require $theme . '/inc/shop-grid-device-settings.php';
	require $theme . '/inc/shop-filter-look-settings.php';
	require $theme . '/inc/shop-controls-look-settings.php';
	require $theme . '/inc/shop-filters-drawer-css.php';
	require $theme . '/inc/shop-toolbar-settings.php';

	$argv = $_SERVER['argv'] ?? array();
	if ( isset( $argv[1] ) && '--print' === $argv[1] ) {
		// The plugin's own builders, loaded the way its unit tests load them.
		require_once dirname( $theme, 2 ) . '/plugins/sgs-blocks/includes/helpers-close-icon.php';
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

	// 1. Unset: the readers answer their own defaults.
	$same( array(), $classes( array(), array() ), 'nothing on the blocks: no body class' );
	$same( 768, $read( array(), array(), 'SGS\Theme\shop_filter_drawer_breakpoint' ), 'the drawer breakpoint is 768' );
	$same( array(), $classes( array( 'sgs_shop_narrow_layout' => 'grid', 'sgs_shop_drawer_caps' => true ), array() ), 'a saved theme mod no longer classes the body' );
	$same( 768, $read( array( 'sgs_shop_filter_drawer_breakpoint' => 1100 ), array(), 'SGS\Theme\shop_filter_drawer_breakpoint' ), 'a saved theme mod drawer breakpoint is not read' );

	// 2. The blocks' values, in the reader's shape (a theme mod saved beside them changes nothing).
	$same( 1024, $read( array( 'sgs_shop_filter_drawer_breakpoint' => 1100 ), array( 'sgs_shop_filter_drawer_breakpoint' => 1024 ), 'SGS\Theme\shop_filter_drawer_breakpoint' ), 'the block drawer width is read, not the theme mod' );
	$same( array( 'sgs-shop-narrow-grid' ), $classes( array(), array( 'sgs_shop_narrow_layout' => 'grid' ) ), 'a block narrow layout classes the body' );
	$same( array(), $classes( array( 'sgs_shop_narrow_layout' => 'grid' ), array( 'sgs_shop_narrow_layout' => 'rows' ) ), 'a block that says rows classes nothing, whatever a theme mod said' );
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
	$same( array( 'sgs-shop-price-thin', 'sgs-shop-price-max' ), $classes( array(), array( 'sgs_shop_price_look' => 'thin-max' ) ), 'the highest-price-only slider is the thin one with its lowest handle hidden' );

	// 3. The sort menu's lines and the result count's words come from the blocks.
	$same( 'Hello %d', $read( array(), array( 'sgs_shop_count_label' => 'Hello %d' ), static fn() => trim( (string) shop_block_setting( 'sgs_shop_count_label', '' ) ) ), 'the count words come from the block' );
	$same( "price|Cheapest\ndate|Newest", $read( array( 'sgs_shop_sort_menu' => 'old|Old' ), array( 'sgs_shop_sort_menu' => "price|Cheapest\ndate|Newest" ), static fn() => shop_block_setting( 'sgs_shop_sort_menu', '' ) ), 'the sort menu lines come from the block' );
	$same( '', $read( array( 'sgs_shop_sort_menu' => 'old|Old' ), array(), static fn() => shop_block_setting( 'sgs_shop_sort_menu', '' ) ), 'with no block menu the default is returned, never a saved theme mod' );
	$same( 'x', $read( array(), array(), static fn() => shop_block_setting( 'sgs_shop_clear_label', 'x' ) ), 'the default passed in is what an unset setting returns' );

	// The result count line, as WooCommerce's block prints it: a line for a list with products, an empty wrapper for none.
	$line  = static function ( int $total, bool $shop, array $block ): string {
		$GLOBALS['t_total'] = $total;
		$GLOBALS['t_shop']  = $shop;
		$GLOBALS['t_block'] = $block;
		$html               = '<div class="wc-block-product-results-count" data-wp-router-region="x">' . ( $total ? '<p class="woocommerce-result-count">Showing all ' . $total . ' results</p>' : '' ) . '</div>';
		return trim( wp_strip_all_tags( apply_shop_count_label( $html ) ) );
	};
	$words = array( 'sgs_shop_count_label' => '%d frames', 'sgs_shop_count_label_single' => '%d frame' );
	$same( '0 frames', $line( 0, true, $words ), 'an empty list is counted in the draft\'s words' );
	$same( '1 frame', $line( 1, true, $words ), 'one product takes the one-product words' );
	$same( '40 frames', $line( 40, true, $words ), 'many products take the plural words' );
	$same( '', $line( 0, false, $words ), 'a page that is not the shop or a product list gains no line' );
	$same( '', $line( 0, true, array() ), 'a site with no count words keeps WooCommerce\'s empty line' );

	// 4. The stylesheet reads the properties the blocks print, with its own fallbacks, and keeps upright cards under the body classes.
	$css = (string) file_get_contents( $theme . '/assets/css/woocommerce.css' );
	$check( str_contains( $css, '--sgs-shop-col-gap: var(--sgs-shop-col-gap-mobile-setting, var(--sgs-shop-gap-phone-setting, 16px));' ), 'css: the mobile column gap reads the mobile setting, then the phone gap, then 16px' );
	$check( str_contains( $css, 'row-gap: var(--sgs-shop-row-gap-mobile-setting, var(--sgs-shop-gap-phone-setting, var(--sgs-shop-row-gap-setting, 24px)));' ), 'css: the mobile row gap reads the mobile setting, then the phone gap, then the row gap, then 24px' );
	$same( 0, substr_count( $css, ':where(body:not(.sgs-shop-narrow-grid))' ), 'css: no one-card-a-row rule is guarded by the narrow-grid class alone' );
	$check( substr_count( $css, ':where(body:not(.sgs-shop-narrow-grid, .sgs-shop-cards-upright))' ) >= 15, 'css: the one-card-a-row rules are guarded by both classes: ' . substr_count( $css, ':where(body:not(.sgs-shop-narrow-grid, .sgs-shop-cards-upright))' ) );

	// 5. The theme registers no shop setting in the Customizer, reads no theme mod for one, and no longer prints a setting from a theme mod.
	$same( array(), $GLOBALS['t_hooks_customize'], 'the theme hooks nothing to customize_register' );
	$reads = array();
	foreach ( glob( $theme . '/inc/shop-*.php' ) as $file ) {
		if ( false !== strpos( (string) file_get_contents( $file ), 'get_theme_mod' ) || false !== strpos( (string) file_get_contents( $file ), 'add_setting' ) ) {
			$reads[] = basename( $file );
		}
	}
	$same( array(), $reads, 'no shop include reads a theme mod or registers a Customizer setting' );
	$gone = array( 'output_shop_controls_look_style', 'output_shop_filter_look_style', 'output_shop_card_dimensions_style', 'output_shop_grid_device_style', 'output_shop_filter_close_style', 'output_shop_columns_wide_style', 'get_shop_filter_boolean_config', 'shop_filters_boolean_markup' );
	$same( array(), array_values( array_filter( $gone, static fn( $f ) => function_exists( __NAMESPACE__ . '\\' . $f ) ) ), 'the theme-mod printers and the Customizer one-switch filter are gone' );

	// 6. The price slider's and the group headings' settings, painted by the plugin's own builders.
	require_once dirname( $theme, 2 ) . '/plugins/sgs-blocks/includes/helpers-close-icon.php';
	require_once dirname( $theme, 2 ) . '/plugins/sgs-blocks/includes/woocommerce/shop-settings/css.php';
	$price = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filter-price-slider', array( 'sgsShopSliderTrackSize' => '8px', 'sgsShopSliderLabelColour' => '#77716a' ), 's' );
	$check( false !== strpos( $price, '.sgs-shop-set.s.s .wc-block-product-filter-price-slider__range{--sgs-price-track:8px;}' ), 'css: the slider bar thickness is written on the range' );
	$check( false !== strpos( $price, '__left,.sgs-shop-set.s.s .wc-block-product-filter-price-slider__right{color:#77716a;}' ), 'css: the price label colour is written on both prices' );
	$same( '', \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filter-price-slider', array(), 's' ), 'css: an unset slider paints nothing' );
	$group = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filters', array( 'sgsShopGroupGap' => '10px', 'sgsShopGroupCountSize' => '12px', 'sgsShopGroupCountColour' => '#77716a' ), 's' );
	$check( false !== strpos( $group, '--sgs-filter-group-gap:10px;--sgs-filter-group-count-size:12px;--sgs-filter-group-count-colour:#77716a;' ), 'css: the group heading settings become the properties the theme reads' );
	$same( '', \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filters', array(), 's' ), 'css: unset group settings paint nothing' );

	// 7. The bar's spacing, the group arrow and the tickable row height.
	$under = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filter-price-slider', array( 'sgsShopSliderSpaceUnder' => '0px' ), 's' );
	$check( false !== strpos( $under, 'padding-bottom:0px' ), 'css: a zero space under the prices is printed' );
	$check( false === strpos( \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filter-price-slider', array(), 's' ), 'padding-bottom' ), 'css: no space under the prices is printed when unset' );
	$spaced = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filter-price-slider', array( 'sgsShopSliderBarSpaceAbove' => '6px', 'sgsShopSliderBarSpaceBelow' => '10px' ), 's' );
	$check( false !== strpos( $spaced, '__range{margin-top:6px;margin-bottom:10px;}' ), 'css: the space above and below the bar is written on the range' );
	$check( false !== strpos( $spaced, '.sgs-shop-set.s.s{padding-top:0;}' ), 'css: a stated space above drops the block\'s own top padding' );
	$check( false === strpos( $price, 'padding-top' ), 'css: a slider with no stated space keeps its padding' );
	$arrow = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filters', array( 'sgsShopGroupArrowSize' => '7.6px' ), 's' );
	$check( false !== strpos( $arrow, '--sgs-filter-group-arrow-side:calc(7.6px * 0.7071);' ), 'css: the arrow width becomes the side of the turned box' );
	$drawer_set = array(
		'sgsShopDrawerPaddingInline' => array( 'desktop' => '24px' ),
		'sgsShopSegmentHeight'       => '42px',
	);
	$drawer     = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filters', $drawer_set, 's' );
	$check( false !== strpos( $drawer, '--sgs-filter-sheet-pad-x:24px' ), 'css: the drawer side space is printed' );
	$check( false !== strpos( $drawer, '--sgs-filter-segment-height:42px' ), 'css: the one-choice buttons\' least height is printed' );
	$plain = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filters', array(), 's' );
	$check( false === strpos( $plain, 'sheet-pad-x' ) && false === strpos( $plain, 'segment-height' ), 'css: empty settings print neither' );
	$rows = \SGS\Blocks\sgs_shop_set_css( 'woocommerce/product-filter-checkbox-list', array( 'sgsShopListRowHeight' => '38px' ), 's' );
	$check( false !== strpos( $rows, '--sgs-filter-list-min:38px' ), 'css: the smallest row height is the property the theme reads' );

	echo "\n$pass passed, $fail failed\n";
	exit( $fail ? 1 : 0 );
}
