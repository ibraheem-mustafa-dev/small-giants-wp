<?php
/**
 * The framework's small-screen preset step-downs stand aside for a client size that is already a range and never exceed
 * a fixed one; heading sizes set per device are printed inside their tiers.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-type-scale-ranges-standalone.php
 *
 * @package SGS\Theme
 */

namespace SGS\Theme {
	/** Stand-in for the theme's own reader of `settings.custom.<key>` (functions.php). */
	function global_custom_setting( string $key ) {
		return 'headingSizes' === $key ? $GLOBALS['sgs_test_headings'] : null;
	}
}

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['sgs_test_sizes']    = array();
	$GLOBALS['sgs_test_headings'] = array();

	function wp_get_global_settings( $path ) {
		return array( 'typography', 'fontSizes' ) === $path ? $GLOBALS['sgs_test_sizes'] : array();
	}

	function add_action() {}
	function add_filter() {}

	class SGS_Breakpoints {
		public static function media( $range ) {
			return 'tablet' === $range ? '@media(max-width:1023.98px)' : '@media(max-width:767.98px)';
		}
	}

	require __DIR__ . '/../../../../theme/sgs-theme/inc/type-scale-ranges.php';

	$failed = 0;
	$check  = static function ( string $name, bool $ok ) use ( &$failed ): void {
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $name . "\n";
		$failed += $ok ? 0 : 1;
	};

	$GLOBALS['sgs_test_sizes'] = array(
		'theme' => array(
			array( 'slug' => 'x-large', 'size' => '24px' ),
			array( 'slug' => 'hero', 'size' => '50px' ),
		),
	);
	$check( 'a fixed size is stated so no step exceeds it', ':root{--sgs-type-size-x-large:24px;--sgs-type-size-hero:50px;}' === \SGS\Theme\type_scale_ranges_css() );

	$sheet = (string) file_get_contents( __DIR__ . '/../../../../theme/sgs-theme/assets/css/type-scale.css' );
	$check( 'every step in the stylesheet is capped by the stated size', 6 === preg_match_all( '/font-size--([a-z-]+): min\((\d+px), var\(--sgs-type-size-\1, \2\)\);/', $sheet ) );

	$GLOBALS['sgs_test_sizes'] = array(
		'theme'  => array( array( 'slug' => 'hero', 'size' => '50px' ), array( 'slug' => 'x-large', 'size' => '24px' ) ),
		'custom' => array( array( 'slug' => 'hero', 'size' => 'clamp(42px,4.4vw,72px)' ) ),
	);
	$css = \SGS\Theme\type_scale_ranges_css();
	$check( 'a client range restores itself at the small tiers', false !== strpos( $css, '@media(max-width:1023.98px){:root:root{--wp--preset--font-size--hero:clamp(42px,4.4vw,72px);}}' ) );
	$check( 'a fixed size beside it is not restored', false === strpos( $css, '--wp--preset--font-size--x-large' ) );

	$GLOBALS['sgs_test_sizes'] = array( 'theme' => array( array( 'slug' => 'regular', 'size' => 'clamp(1px,1vw,2px)' ) ) );
	$check( 'reading sizes are never touched', '' === \SGS\Theme\type_scale_ranges_css() );

	$GLOBALS['sgs_test_sizes'] = array( 'custom' => array( array( 'slug' => 'hero', 'size' => 'clamp(1px,2vw,3px);}</style><script>' ) ) );
	$check( 'a value that could break out of the rule is ignored', '' === \SGS\Theme\type_scale_ranges_css() );

	$fluid = static function ( string $size ): string {
		$GLOBALS['sgs_test_sizes'] = array( 'custom' => array( array( 'slug' => 'hero', 'size' => $size ) ) );
		return \SGS\Theme\type_scale_ranges_css();
	};
	$check( 'a comment opener inside a clamp() is refused', '' === $fluid( 'clamp(1px,/*,2px)' ) );
	$check( 'a comment closer is refused', '' === $fluid( 'clamp(1px,*/,2vw)' ) );
	$check( 'a bare viewport length is kept', '' !== $fluid( '5vw' ) );
	$check( 'a min() with a viewport unit is kept', '' !== $fluid( 'min(5vw, 3rem)' ) );
	$check( 'a calc() with a viewport unit is kept', '' !== $fluid( 'calc(1rem + 2vw)' ) );
	$check( 'a max() with a container unit is kept', '' !== $fluid( 'max(2rem, 4cqi)' ) );
	$check( 'a clamp() with a viewport unit is kept', '' !== $fluid( 'clamp(2rem, 4vw, 3rem)' ) );
	$check( 'a plain rem size is stepped down', ':root{--sgs-type-size-hero:2rem;}' === $fluid( '2rem' ) );
	$check( 'a plain px size is stepped down', ':root{--sgs-type-size-hero:32px;}' === $fluid( '32px' ) );
	$check( 'a clamp() with no viewport unit is kept as written', '' !== $fluid( 'clamp(1rem, 2rem, 3rem)' ) );
	$check( 'a calc() with no viewport unit is stepped down', '' === $fluid( 'calc(1rem + 2px)' ) );
	$check( 'unbalanced parentheses are refused', '' === $fluid( 'clamp(1rem, 4vw, 3rem' ) );

	$GLOBALS['sgs_test_sizes']    = array();
	$GLOBALS['sgs_test_headings'] = array(
		'h1' => array( 'mobile' => '34px' ),
		'h2' => array( 'tablet' => '44px', 'mobile' => '34px;}body{display:none' ),
	);
	$check( 'heading sizes are printed in their own tiers, unsafe values dropped', '@media(max-width:1023.98px){html h2{font-size:44px;}}@media(max-width:767.98px){html h1{font-size:34px;}}' === \SGS\Theme\type_scale_ranges_css() );
	$check( 'the editor canvas gets the same CSS', array( array( 'css' => \SGS\Theme\type_scale_ranges_css() ) ) === \SGS\Theme\type_scale_ranges_in_editor( array() )['styles'] );
	$GLOBALS['sgs_test_headings'] = array();

	$functions = (string) file_get_contents( __DIR__ . '/../../../../theme/sgs-theme/functions.php' );
	$check( 'NEGATIVE CONTROL: the theme prints the ranges after the type scale stylesheet', 1 === preg_match( "/wp_add_inline_style\(\s*'sgs-type-scale',\s*type_scale_ranges_css\(\)\s*\)/", $functions ) );
	$check( 'the check fails once the call is deleted', 0 === preg_match( "/wp_add_inline_style\(\s*'sgs-type-scale',\s*type_scale_ranges_css\(\)\s*\)/", str_replace( "wp_add_inline_style( 'sgs-type-scale', type_scale_ranges_css() );", '', $functions ) ) );

	echo $failed ? "FAILED {$failed}\n" : "All passed\n";
	exit( $failed ? 1 : 0 );
}
