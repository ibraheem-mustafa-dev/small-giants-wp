<?php
/**
 * Standalone runner for sgs/nav-bar-menu `itemBorderScope`.
 *
 *   php plugins/sgs-blocks/tests/php/run-nav-bar-menu-border-scope-standalone.php
 *
 * Runs the shipped `sgs_nav_shared_item_state_css()` and asserts: with the attribute unset (or 'item') the underline is the
 * item box's own border (the box is the link, or the wrapper round the link and its arrow); with 'label' the box paints no
 * border width or style, a flat band is drawn on its `::after` at the box's bottom edge, masked in to the box's content
 * (the label and the arrow) and reading the box's border colour, the Sweep band takes the same geometry, and the drawer
 * menu (no such attribute) keeps the box's own border.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// CLI test harness (not shipped code).
// phpcs:disable

if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', dirname( __DIR__, 2 ) . '/' );
}
$plugin = dirname( __DIR__, 2 );
require_once $plugin . '/scripts/qa/lib/wp-stubs.php';
foreach ( array( 'render-helpers', 'helpers-typography', 'helpers-colour-wcag', 'nav-menu-treatments', 'sweep-css', 'nav-menu-css', 'nav-menu-item-border-featured-css', 'nav-menu-item-transition-css', 'nav-menu-item-padding-css', 'nav-menu-caret-css' ) as $include ) {
	require_once $plugin . '/includes/' . $include . '.php';
}
if ( ! function_exists( 'sgs_nav_shared_typography_hover_rule' ) ) {
	function sgs_nav_shared_typography_hover_rule( ...$args ) {
		return '';
	}
}

$failures = 0;
$checks   = 0;
$check    = static function ( bool $ok, string $label ) use ( &$failures, &$checks ): void {
	++$checks;
	if ( ! $ok ) {
		++$failures;
		echo "FAIL: $label\n";
	}
};
$has = static function ( string $haystack, string $needle ): bool {
	return false !== strpos( $haystack, $needle );
};

$base = array(
	'itemBorderWidth'         => array( 'bottom' => '2px' ),
	'itemBorderStyle'         => 'solid',
	'itemBorderColour'        => 'transparent',
	'itemBorderColourCurrent' => '#D8CA50',
);
$box  = '.u .sgs-nav-bar-menu__box';
$band = 'content:"";position:absolute;bottom:0;inset-inline:0;box-sizing:border-box;padding-inline:inherit;';

// Negative control: unset and 'item' print the link's own border, and no band.
$unset = sgs_nav_shared_item_state_css( $base, '.u', 'sgs-nav-bar-menu' );
$item  = sgs_nav_shared_item_state_css( $base + array( 'itemBorderScope' => 'item' ), '.u', 'sgs-nav-bar-menu' );
$check( $has( $unset, $box . '{border-width:0 0 2px 0;border-style:solid;}' ), '1. unset: the item box carries the border width and style: ' . $unset );
$check( ! $has( $unset, 'border-bottom-color:inherit' ), '1. unset: no label band' );
$check( $unset === $item, '2. an explicit \'item\' prints exactly what unset prints' );

// Positive: label.
$label = sgs_nav_shared_item_state_css( $base + array( 'itemBorderScope' => 'label' ), '.u', 'sgs-nav-bar-menu' );
$check( ! $has( $label, 'border-width:' ) && ! $has( $label, 'border-style:' ), '3. label: the box paints no border width or style: ' . $label );
$check( $has( $label, $box . '::after{' . $band ) && $has( $label, 'content-box border-box;border-bottom:2px solid currentColor;border-bottom-color:inherit;pointer-events:none;}' ), '3. label: a flat band at the box bottom, masked to the box\'s content, reading the box\'s border colour' );
$check( $has( $label, $box . '{position:relative;}' ), '3. label: the box is the band\'s containing block' );
$check( ! $has( $label, '__subtoggle)::after' ), '3. label: one band per item, the same rule with an arrow and without' );
$check( $has( $label, 'border-color:#D8CA50' ), '3. label: the current colour still rides the box\'s border-color the band inherits' );
$check( ! $has( $label, 'border-radius:' ), '3. label: no radius reaches the band' );

// No bottom width: nothing painted.
$none = sgs_nav_shared_item_state_css( array( 'itemBorderScope' => 'label', 'itemBorderColour' => '#fff' ), '.u', 'sgs-nav-bar-menu' );
$check( ! $has( $none, 'border-bottom:' ), '4. label with no width prints no band' );

// Sweep takes the label geometry.
$sweep_attrs = $base + array( 'itemBorderColourHover' => '#D8CA50' );
$sweep_t     = array( 'itemBorderHoverTreatment' => 'sweep' );
$sweep_item  = sgs_nav_shared_item_state_css( $sweep_attrs, '.u', 'sgs-nav-bar-menu', $sweep_t );
$sweep_label = sgs_nav_shared_item_state_css( $sweep_attrs + array( 'itemBorderScope' => 'label' ), '.u', 'sgs-nav-bar-menu', $sweep_t );
$check( $has( $sweep_item, 'inset-inline:0;bottom:calc(-1 * 2px);height:2px;' ), '5. sweep unset: the band keeps its item-wide geometry' );
$check( $has( $sweep_label, $box . '::after{' . $band ) && $has( $sweep_label, 'background-origin:content-box;background-clip:content-box;height:2px;' ), '5. sweep label: the band spans the box\'s content at its bottom: ' . $sweep_label );

// Drawer: no attribute, so the output never changes.
$drawer = sgs_nav_shared_item_state_css( $base, '.u', 'sgs-nav-drawer-menu' );
$check( ! $has( $drawer, 'border-bottom-color:inherit' ) && $has( $drawer, '.u .sgs-nav-drawer-menu__box{border-width:' ), '6. drawer: the row border is the row box\'s own' );

// The line gap (`itemBorderOffset`) lifts both label bands off the box's bottom edge; unset sits on it.
$lifted_band = str_replace( 'bottom:0;', 'bottom:3px;', $band );
$lift        = array( 'itemBorderScope' => 'label', 'itemBorderOffset' => '3px' );
$lifted      = sgs_nav_shared_item_state_css( $base + $lift, '.u', 'sgs-nav-bar-menu' );
$check( $has( $lifted, $box . '::after{' . $lifted_band ), '7. label with a gap: the band sits that far above the box bottom: ' . $lifted );
$check( $has( sgs_nav_shared_item_state_css( $sweep_attrs + $lift, '.u', 'sgs-nav-bar-menu', $sweep_t ), $box . '::after{' . $lifted_band ), '7. label with a gap: the sweep band is lifted too' );
$check( $item === sgs_nav_shared_item_state_css( $base + array( 'itemBorderScope' => 'item', 'itemBorderOffset' => '3px' ), '.u', 'sgs-nav-bar-menu' ), '7. a border across the item does not move' );
$check( $label === sgs_nav_shared_item_state_css( $base + array( 'itemBorderScope' => 'label', 'itemBorderOffset' => '3px;}x{' ), '.u', 'sgs-nav-bar-menu' ), '7. a value that is no length is ignored' );

if ( $failures ) {
	echo "\n$failures of $checks checks FAILED.\n";
	exit( 1 );
}
echo "All $checks checks passed.\n";
