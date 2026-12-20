<?php
/**
 * Standalone runner: font fallback metrics with a zero or missing value skip the family instead of dividing by zero,
 * and the first-paint preload finds a face file whether or not it has metrics.
 *
 * Run: php theme/sgs-theme/tests/run-font-fallback-standalone.php
 *
 * @package SGS\Theme
 */

namespace {
	define( 'ABSPATH', __DIR__ );
	$GLOBALS['t_dir'] = sys_get_temp_dir() . '/sgs-ff-' . getmypid();
	mkdir( $GLOBALS['t_dir'] . '/assets/fonts', 0777, true );
	file_put_contents(
		$GLOBALS['t_dir'] . '/assets/fonts/fallback-metrics.json',
		json_encode(
			array(
				'bases' => array( 'sans-serif' => array( 'local' => 'Arial', 'avgWidth' => 0.5 ) ),
				'fonts' => array(
					'ok/ok.woff2'     => array( 'unitsPerEm' => 1000, 'ascender' => 900, 'descender' => -200, 'lineGap' => 0, 'avgWidth' => 0.4 ),
					'zero/zero.woff2' => array( 'unitsPerEm' => 0, 'ascender' => 900, 'descender' => -200, 'lineGap' => 0, 'avgWidth' => 0.4 ),
					'gone/gone.woff2' => array( 'ascender' => 900, 'descender' => -200, 'lineGap' => 0, 'avgWidth' => 0.4 ),
				),
			)
		)
	);
	function add_action( ...$a ) {}
	function add_filter( ...$a ) {}
	function get_theme_file_path( $f ) {
		return $GLOBALS['t_dir'] . '/' . $f;
	}
	function get_theme_file_uri( $f ) {
		return 'https://example.test/wp-content/themes/sgs-theme/' . $f;
	}
	function wp_get_global_styles() {
		return $GLOBALS['t_styles'] ?? array();
	}
	function wp_get_global_settings() {
		return $GLOBALS['t_families'] ?? array();
	}
	function apply_filters( $hook, $value ) {
		return 'sgs_first_paint_font_slugs' === $hook && isset( $GLOBALS['t_extra'] ) ? array_merge( $value, $GLOBALS['t_extra'] ) : $value;
	}
	function esc_url( $u ) {
		return $u;
	}
}

namespace SGS\Theme {
	require dirname( __DIR__ ) . '/inc/font-fallback.php';

	$pass  = 0;
	$fail  = 0;
	$check = static function ( bool $ok, string $label ) use ( &$pass, &$fail ): void {
		$ok ? $pass++ : $fail++;
		echo ( $ok ? 'PASS ' : 'FAIL ' ) . $label . "\n";
	};
	$family = static fn( string $src ): array => array(
		'fontFamily' => '"Test", sans-serif',
		'slug'       => 'test',
		'fontFace'   => array( array( 'src' => array( $src ), 'fontWeight' => '400' ) ),
	);

	$check( null !== font_fallback_for_family( $family( 'file:./assets/fonts/ok/ok.woff2' ) ), 'a family with complete metrics gets a fallback rule' );
	// The browser asks the fallback face only for the characters in its range, so an arrow the web font lacks comes from the next font of the stack.
	preg_match( '/unicode-range:([^;}]+)/', (string) ( font_fallback_for_family( $family( 'file:./assets/fonts/ok/ok.woff2' ) )['css'] ?? '' ), $range );
	$holds = static function ( int $code ) use ( $range ): bool {
		foreach ( explode( ',', $range[1] ?? 'U+0-10FFFF' ) as $part ) {
			$ends = array_map( 'hexdec', explode( '-', str_replace( 'U+', '', trim( $part ) ) ) );
			if ( $code >= $ends[0] && $code <= ( $ends[1] ?? $ends[0] ) ) {
				return true;
			}
		}
		return false;
	};
	$check( $holds( 0x61 ) && $holds( 0xA3 ) && $holds( 0xE9 ) && $holds( 0x2019 ) && $holds( 0x2014 ) && $holds( 0x20AC ), 'the fallback holds the place of letters, accents, punctuation and currency' );
	$check( ! $holds( 0x2192 ) && ! $holds( 0x2713 ) && ! $holds( 0x2605 ), 'the fallback never draws an arrow, a tick or a star' );
	$zero = null;
	try {
		$zero = font_fallback_for_family( $family( 'file:./assets/fonts/zero/zero.woff2' ) );
		$check( null === $zero, 'unitsPerEm 0 skips the family, no division by zero' );
	} catch ( \DivisionByZeroError $e ) {
		$check( false, 'unitsPerEm 0 skips the family, no division by zero' );
	}
	$check( null === font_fallback_for_family( $family( 'file:./assets/fonts/gone/gone.woff2' ) ), 'a missing unitsPerEm skips the family' );

	$check( 'https://example.test/wp-content/themes/sgs-theme/assets/fonts/ok/ok.woff2' === font_fallback_preload_url( $family( 'file:./assets/fonts/ok/ok.woff2' ) ), 'a face with metrics preloads its theme file' );
	$check( 'https://example.test/wp-content/uploads/f/a.woff2' === font_fallback_preload_url( $family( 'https://example.test/wp-content/uploads/f/a.woff2' ) ), 'an uploads face with no metrics still preloads' );
	$check( 'https://example.test/wp-content/themes/sgs-theme/assets/fonts/other/b.woff2' === font_fallback_preload_url( $family( 'file:./assets/fonts/other/b.woff2' ) ), 'a theme face with no metrics still preloads' );
	$check( '' === font_fallback_preload_url( $family( 'https://example.test/x.ttf' ) ), 'a non-woff2 face is not preloaded' );

	// Preset overrides from the merged settings (role presets and the custom origin).
	$face  = $family( 'file:./assets/fonts/ok/ok.woff2' );
	$alias = static fn( string $slug, string $stack ): array => array(
		'slug'       => $slug,
		'fontFamily' => $stack,
	);
	$css   = font_fallback_preset_overrides(
		array(
			'theme'  => array( $alias( 'body', 'Test, sans-serif' ), $alias( 'mono', 'Courier, monospace' ) ),
			'custom' => array( $face ),
		)
	);
	$check( false !== strpos( $css, '--wp--preset--font-family--body:Test, "Test Fallback", sans-serif' ), 'a role preset that only names the font gets the fallback from a face in another origin' );
	$check( false !== strpos( $css, '--wp--preset--font-family--test:"Test", "Test Fallback", sans-serif' ), 'a custom-origin family with its own face gets the fallback' );
	$check( false === strpos( $css, 'font-family--mono' ), 'a preset whose font has no metrics is left alone' );
	$check( 0 === strpos( $css, ':root{' ) && '}' === substr( $css, -1 ), 'the overrides are one :root rule' );
	$css = font_fallback_preset_overrides(
		array(
			'theme'  => array( $alias( 'body', 'Test, sans-serif' ), $face ),
			'custom' => array( $alias( 'body', 'Test, "Test Fallback", sans-serif' ) ),
		)
	);
	$check( false === strpos( $css, 'font-family--body' ), 'a later origin whose stack already holds the fallback wins with no override' );
	$css = font_fallback_preset_overrides(
		array(
			'theme'  => array( $face ),
			'custom' => array( $alias( 'body', 'Other, serif' ), $alias( 'h', 'Test, sans-serif;}body{color:red' ) ),
		)
	);
	$check( false === strpos( $css, 'font-family--body' ) && false === strpos( $css, 'color:red;' ) && false === strpos( $css, '}body{' ), 'a stack cannot close the rule, and a preset of another font gets nothing' );
	$check( '' === font_fallback_preset_overrides( array( 'theme' => array( $alias( 'body', 'Test, sans-serif' ) ) ) ), 'no face with metrics anywhere gives no rule' );
	$css = font_fallback_preset_overrides( array( 'theme' => array( $face, $alias( 'bodyFont', 'Test, sans-serif' ), $alias( 'heading2', 'Test, sans-serif' ) ) ) );
	$check( false !== strpos( $css, '--wp--preset--font-family--body-font:' ) && false !== strpos( $css, '--wp--preset--font-family--heading-2:' ), 'camelCase and numbered slugs get the variable name WordPress prints (body-font, heading-2)' );

	// First-paint preload: the h1 and body fonts, then the first screen's fonts from the filter, role presets followed to
	// the file their first font names, at most FIRST_PAINT_FONT_LIMIT files.
	$named = static fn( string $slug, string $name, string $file ): array => array(
		'slug'       => $slug,
		'fontFamily' => $name . ', sans-serif',
		'fontFace'   => array( array( 'src' => array( 'file:./assets/fonts/' . $file ) ) ),
	);
	$GLOBALS['t_families'] = array(
		'theme' => array(
			$named( 'serif-face', 'Serif', 's/s.woff2' ),
			$named( 'sans-face', 'Sans', 'n/n.woff2' ),
			$named( 'hand', 'Hand', 'h/h.woff2' ),
			$named( 'mono', 'Mono', 'm/m.woff2' ),
			$named( 'extra', 'Extra', 'e/e.woff2' ),
			$alias( 'display', 'Hand, cursive' ),
		),
	);
	$GLOBALS['t_styles'] = array(
		'elements'   => array( 'h1' => array( 'typography' => array( 'fontFamily' => 'var:preset|font-family|serif-face' ) ) ),
		'typography' => array( 'fontFamily' => 'var(--wp--preset--font-family--sans-face)' ),
	);
	$preloads = static function (): array {
		ob_start();
		preload_first_paint_fonts();
		preg_match_all( '#fonts/([a-z]/[a-z]\.woff2)#', (string) ob_get_clean(), $m );
		return $m[1];
	};
	$GLOBALS['t_extra'] = array();
	$check( array( 's/s.woff2', 'n/n.woff2' ) === $preloads(), 'with no first-screen fonts the h1 and body fonts preload, in that order' );
	$GLOBALS['t_extra'] = array( 'display' );
	$check( array( 's/s.woff2', 'n/n.woff2', 'h/h.woff2' ) === $preloads(), 'a role preset the first screen names preloads the file of the font it names' );
	$GLOBALS['t_extra'] = array( 'hand', 'display', 'mono', 'extra', 'nothing-here' );
	$check( array( 's/s.woff2', 'n/n.woff2', 'h/h.woff2', 'm/m.woff2' ) === $preloads(), 'a file is preloaded once and never more than four files' );

	echo "{$pass} passed, {$fail} failed\n";
	exit( $fail > 0 ? 1 : 0 );
}
