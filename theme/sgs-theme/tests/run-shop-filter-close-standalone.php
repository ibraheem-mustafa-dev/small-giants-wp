<?php
/**
 * Standalone runner: the shop filter drawer's close button size and line thickness
 * (inc/shop-filter-close-settings.php, Customizer > Shop Filters).
 *
 * - Unset (blank, the default) nothing is printed, so the close icon keeps the 20px and the stroke 2 its SVG markup
 *   carries; set, they print as `--sgs-filter-close-size` and `--sgs-filter-close-stroke` on :root, in px.
 * - Values are kept inside a range (size 12 to 64px, thickness 0.5 to 6) so a typed 0 cannot hide the icon.
 * - woocommerce.css draws the icon from those properties with the markup's own values as the fallbacks.
 *
 * Run: php theme/sgs-theme/tests/run-shop-filter-close-standalone.php
 * Print: php theme/sgs-theme/tests/run-shop-filter-close-standalone.php --print '<json of theme mods>'
 *   writes the CSS the theme adds after woocommerce.css for those saved values (used by tests/shop-grid-device.test.mjs).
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
	function __( $text ) {
		return $text;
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
	require $theme . '/inc/shop-filter-close-settings.php';

	$printed = static function ( array $mods ): string {
		$GLOBALS['t_mods']       = $mods;
		$GLOBALS['t_inline_css'] = array();
		output_shop_filter_close_style();
		return implode( '', array_map( static fn( $r ) => 'sgs-woocommerce' === $r[0] ? $r[1] : 'WRONG-HANDLE', $GLOBALS['t_inline_css'] ) );
	};

	$argv = $_SERVER['argv'] ?? array();
	if ( isset( $argv[1] ) && '--print' === $argv[1] ) {
		echo $printed( json_decode( $argv[2] ?? '{}', true ) ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- CLI test output.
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

	$same( '', $printed( array() ), 'nothing saved: nothing printed' );
	$same( '', $printed( array( 'sgs_shop_filter_close_size' => '', 'sgs_shop_filter_close_stroke' => '' ) ), 'blank values: nothing printed' );
	$same( ':root{--sgs-filter-close-size:28px}', $printed( array( 'sgs_shop_filter_close_size' => '28' ) ), 'a size alone' );
	$same( ':root{--sgs-filter-close-stroke:1.5px}', $printed( array( 'sgs_shop_filter_close_stroke' => '1.5' ) ), 'a thickness alone' );
	$same( ':root{--sgs-filter-close-size:24px;--sgs-filter-close-stroke:3px}', $printed( array( 'sgs_shop_filter_close_size' => '24', 'sgs_shop_filter_close_stroke' => '3' ) ), 'both, size first' );
	$same( ':root{--sgs-filter-close-size:12px;--sgs-filter-close-stroke:0.5px}', $printed( array( 'sgs_shop_filter_close_size' => '0', 'sgs_shop_filter_close_stroke' => '0' ) ), 'a typed 0 is held at the floor, so the icon never disappears' );
	$same( ':root{--sgs-filter-close-size:64px;--sgs-filter-close-stroke:6px}', $printed( array( 'sgs_shop_filter_close_size' => '500', 'sgs_shop_filter_close_stroke' => '80' ) ), 'large values are held at the ceiling' );
	$same( '', $printed( array( 'sgs_shop_filter_close_size' => 'abc' ) ), 'text prints nothing' );
	$GLOBALS['t_style_off'] = true;
	$same( '', $printed( array( 'sgs_shop_filter_close_size' => '28' ) ), 'no sgs-woocommerce stylesheet: nothing printed' );
	$GLOBALS['t_style_off'] = false;

	$same( '', sanitize_shop_filter_close_number( '' ), 'sanitiser: blank stays blank' );
	$same( '', sanitize_shop_filter_close_number( 'abc' ), 'sanitiser: text is blank' );
	$same( '2.5', sanitize_shop_filter_close_number( '2.46' ), 'sanitiser: one decimal place' );
	$same( '2', sanitize_shop_filter_close_number( '-2' ), 'sanitiser: the sign is dropped' );

	$manager = new \WP_Customize_Manager();
	register_shop_filter_close_customizer_settings( $manager );
	$same( array( 'sgs_shop_filter_close_size', 'sgs_shop_filter_close_stroke' ), array_keys( $manager->controls ), 'two controls registered' );
	$check( array() === array_filter( $manager->settings, static fn( $s ) => '' !== $s['default'] ), 'both are blank by default' );
	$check( array() === array_filter( $manager->controls, static fn( $c ) => 'sgs_shop_filters' !== $c['section'] || 'number' !== $c['type'] ), 'both are numbers in the Shop Filters section' );
	$check( in_array( array( 'customize_register', __NAMESPACE__ . '\register_shop_filter_close_customizer_settings', 10 ), $GLOBALS['t_actions'], true ), 'hooked to customize_register' );
	$check( in_array( array( 'wp_enqueue_scripts', __NAMESPACE__ . '\output_shop_filter_close_style', 20 ), $GLOBALS['t_actions'], true ), 'printed on wp_enqueue_scripts at priority 20' );

	$css = (string) file_get_contents( $theme . '/assets/css/woocommerce.css' );
	$check( 1 === preg_match( '/\.sgs-shop-filters__close svg \{\s*width: var\(--sgs-filter-close-size, 20px\);\s*height: var\(--sgs-filter-close-size, 20px\);\s*stroke-width: var\(--sgs-filter-close-stroke, 2px\);\s*\}/', $css ), 'css: the close icon reads both properties, falling back to 20px and 2' );
	$markup = (string) file_get_contents( $theme . '/inc/shop-filters-first-paint.php' );
	$check( str_contains( $markup, 'width="20" height="20"' ) && str_contains( $markup, 'stroke-width="2"' ), 'the SVG markup still carries the 20px and the stroke 2 the fallbacks match' );

	echo "\n$pass passed, $fail failed\n";
	exit( $fail ? 1 : 0 );
}
