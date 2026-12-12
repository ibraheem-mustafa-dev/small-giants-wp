<?php
/**
 * Child process for NavCaretStrokeWidthTest: sgs_nav_menu_caret_css (the one function both nav blocks print their caret CSS
 * through) prints submenuCaretStrokeWidth as a stroke-width on the caret glyph, and nothing when unset.
 * Prints one line per check: "PASS label" or "FAIL label | got: ...".
 *
 * @package SGS\Blocks\Tests
 */

declare(strict_types=1);

// phpcs:disable
if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}
foreach ( array( 'esc_attr', 'esc_html', 'sanitize_key', 'sanitize_html_class', 'sanitize_hex_color' ) as $sgs_stub ) {
	if ( ! function_exists( $sgs_stub ) ) {
		eval( "function {$sgs_stub}( \$s ) { return (string) \$s; }" );
	}
}
if ( ! function_exists( 'wp_get_global_settings' ) ) {
	function wp_get_global_settings() {
		return array();
	}
}
if ( ! function_exists( 'wp_parse_args' ) ) {
	function wp_parse_args( $args, $defaults = array() ) {
		return array_merge( $defaults, (array) $args );
	}
}

function chk( bool $cond, string $label, string $got = '' ): void {
	echo ( $cond ? 'PASS  ' : 'FAIL  ' ) . $label . ( $cond ? '' : ' | got: ' . $got ) . "\n";
}

$root = dirname( __DIR__, 2 );
require_once $root . '/includes/render-helpers.php';
require_once $root . '/includes/nav-menu-caret-css.php';

$blocks = array( 'sgs-nav-bar-menu', 'sgs-nav-drawer-menu' );
foreach ( $blocks as $bem ) {
	// The draft's caret (Indus header): an 11px glyph drawn with a 1.24px line.
	$css = sgs_nav_menu_caret_css( '.u', $bem, array( 'submenuCaretSize' => '11px', 'submenuCaretStrokeWidth' => '1.24px' ) );
	chk( 1 === preg_match( '/\.u \.' . preg_quote( $bem, '/' ) . '__caret svg\{[^}]*stroke-width:1\.24px;/', $css ), "$bem: 1.24px prints on the caret glyph itself", $css );
	chk( false !== strpos( $css, 'width:11px;height:11px' ), "$bem: the size setting still prints beside it", $css );
	// The line keeps its width whatever the glyph's own drawing scale: every drawn child inherits it and keeps it unscaled.
	chk( 1 === preg_match( '/__caret svg \*\{[^}]*stroke-width:inherit;[^}]*vector-effect:non-scaling-stroke;/', $css ), "$bem: drawn shapes take the glyph's width unscaled", $css );

	$unset = sgs_nav_menu_caret_css( '.u', $bem, array( 'submenuCaretSize' => '14px' ) );
	chk( false === strpos( $unset, 'stroke-width' ) && false === strpos( $unset, 'vector-effect' ), "$bem: unset stroke width prints nothing (control)", $unset );
	chk( false !== strpos( $unset, 'width:14px;height:14px' ), "$bem: control, the caret size still prints", $unset );

	// The width stands alone: no caret size needed, and the size rule is not printed for it.
	$alone = sgs_nav_menu_caret_css( '.u', $bem, array( 'submenuCaretStrokeWidth' => '0.5px' ) );
	chk( false !== strpos( $alone, 'stroke-width:0.5px;' ), "$bem: a width with no size prints", $alone );
	chk( false === strpos( $alone, 'height:' ), "$bem: a width with no size prints no size rule", $alone );

	// A value that is not a single length prints nothing (an unsafe or malformed value never reaches the stylesheet).
	foreach ( array( 'thick', '1px 2px', '2px;color:red', 'url(x)', '', null, 3 ) as $bad ) {
		$o = sgs_nav_menu_caret_css( '.u', $bem, array( 'submenuCaretStrokeWidth' => $bad ) );
		chk( '' === $o, "$bem: stroke width " . var_export( $bad, true ) . ' prints nothing', $o );
	}

	// The other caret settings are unchanged by the new one (control): opacity and gap print as before.
	$with  = sgs_nav_menu_caret_css( '.u', $bem, array( 'submenuCaretOpacity' => 0.5, 'submenuCaretGap' => '6px', 'submenuCaretStrokeWidth' => '1px' ) );
	$plain = sgs_nav_menu_caret_css( '.u', $bem, array( 'submenuCaretOpacity' => 0.5, 'submenuCaretGap' => '6px' ) );
	$strip = preg_replace( '/[^{}]*svg(?: \*)?\{[^}]*(?:stroke-width|vector-effect)[^}]*\}/', '', $with );
	chk( $strip === $plain, "$bem: nothing else in the caret CSS changes", $with );
}

// Both blocks declare the setting as an empty-by-default length string, so no existing site's markup changes.
foreach ( array( 'nav-bar-menu', 'nav-drawer-menu' ) as $slug ) {
	$json = json_decode( (string) file_get_contents( $root . "/src/blocks/$slug/block.json" ), true );
	$attr = $json['attributes']['submenuCaretStrokeWidth'] ?? null;
	chk( is_array( $attr ) && 'string' === ( $attr['type'] ?? '' ) && '' === ( $attr['default'] ?? null ), "$slug block.json: submenuCaretStrokeWidth is a string defaulting to empty", json_encode( $attr ) );
}
