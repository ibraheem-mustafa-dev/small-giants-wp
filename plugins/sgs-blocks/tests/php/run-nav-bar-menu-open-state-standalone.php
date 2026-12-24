<?php
/**
 * Standalone runner for the sgs/nav-bar-menu Open state (`itemBgOpen`, `itemColourOpen`).
 *
 *   php plugins/sgs-blocks/tests/php/run-nav-bar-menu-open-state-standalone.php
 *
 * Runs the shipped `sgs_nav_shared_item_state_css()` (includes/nav-menu-css.php) and asserts: the item's open look is
 * keyed on the item box that is or holds the trigger, `:has( > [data-sgs-mega-trigger][aria-expanded="true"] )`, so a
 * button trigger, a link-as-trigger and a link beside a separate chevron trigger all take it and a leaf item never
 * does; the background paints on the box's `::before` layer with its alpha kept, a palette slug resolves to its token
 * and a custom colour passes through; the text colour paints on the box; neither attribute set prints no open rule; and
 * the markup the selectors are keyed on is what the block prints. It also asserts that a mega item keeps its hover
 * border, background and sweep line, and not its hover words, while the pointer or the keyboard is in its panel.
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

// Defined in each menu block's render.php (not loadable here); it builds the typography hover rule, which this test does
// not assert on.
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

$open_box = '.u .sgs-nav-bar-menu__box:is([data-sgs-mega-trigger]:where([aria-expanded="true"]), :has(> [data-sgs-mega-trigger]:where([aria-expanded="true"])))';

$css = sgs_nav_shared_item_state_css( array( 'itemBgOpen' => 'rgba(10,126,168,.12)', 'itemColourOpen' => '#0a7ea8' ), '.u', 'sgs-nav-bar-menu' );
$check( $has( $css, $open_box . '::before{background-color:#0A7EA81F;}' ), '1. the open background paints on the item box\'s ::before layer with its alpha kept (#0A7EA81F, the colour helper\'s hex form of rgba(10,126,168,.12)): ' . $css );
$check( $has( $css, $open_box . '{color:#0a7ea8;}' ), '1. the open text colour paints on the item box, so the words and the arrow take it' );
$check( $has( $css, '.u .sgs-nav-bar-menu__box{position:relative;isolation:isolate;}' ), '1. an open fill alone still sets up the ::before layer (stacking context)' );
$check( ! $has( $css, '.sgs-nav-bar-menu__item:not(' ) && ! $has( $css, '.sgs-nav-bar-menu__link[aria-expanded' ), '1. the selector is the box holding the trigger, never the bare link, so a leaf item (no trigger) stays plain' );

$slug = sgs_nav_shared_item_state_css( array( 'itemBgOpen' => 'primary', 'itemColourOpen' => 'surface' ), '.u', 'sgs-nav-bar-menu' );
$check( $has( $slug, $open_box . '::before{background-color:var(--wp--preset--color--primary, currentColor);}' ) && $has( $slug, $open_box . '{color:var(--wp--preset--color--surface, currentColor);}' ), '2. palette slugs resolve to their tokens: ' . $slug );

$none = sgs_nav_shared_item_state_css( array(), '.u', 'sgs-nav-bar-menu' );
$check( ! $has( $none, $open_box ), '3. neither attribute set prints no open rule' );
$text_only = sgs_nav_shared_item_state_css( array( 'itemColourOpen' => '#0a7ea8' ), '.u', 'sgs-nav-bar-menu' );
$check( $has( $text_only, $open_box . '{color:#0a7ea8;}' ) && ! $has( $text_only, $open_box . '::before' ), '3. text colour alone prints no background rule' );

// The markup the selectors key on.
$markup = (string) file_get_contents( $plugin . '/includes/nav-menu-markup.php' );
$check( 3 <= substr_count( $markup, 'data-sgs-mega-trigger aria-expanded="false"' ) + substr_count( $markup, 'data-sgs-mega-trigger aria-expanded' ), '4. every panel trigger the block prints carries data-sgs-mega-trigger and aria-expanded' );
$check( $has( $markup, 'class="sgs-nav-bar-menu__submenu-root"' ) && $has( $markup, "'sgs-nav-bar-menu__mega'" ) && $has( $markup, 'sgs-nav-bar-menu__box sgs-focus-card' ), '4. the dropdown root, the mega root and the split item\'s box are the elements the selectors name' );

// A mega item holds its border and background while its panel is in use; its words do not hold.
$hold_attrs = array(
	'itemColourHover'       => '#111111',
	'itemBgHover'           => '#222222',
	'itemBorderWidth'       => array( 'bottom' => '2px' ),
	'itemBorderColourHover' => array( 'desktop' => array( 'bottom' => '#333333' ), 'tablet' => array( 'bottom' => '#444444' ) ),
);
$hold   = sgs_nav_shared_item_state_css( $hold_attrs, '.u', 'sgs-nav-bar-menu', array( 'itemBorderHoverTreatment' => 'swap' ) );
$flat   = preg_replace( '/\s+/', ' ', $hold );
$member = static function ( string $css, string $selector ): string {
	preg_match_all( '/(?:^|[{},])\s*' . preg_quote( $selector, '/' ) . '(?:,[^{}]*)?\{([^{}]*)\}/', $css, $m );
	return implode( '|', $m[1] );
};
$pointer = ':where(:root:not(.sgs-touch-input)) .u :where(.sgs-nav-bar-menu__mega):hover > .sgs-nav-bar-menu__box';
$keys    = '.u .sgs-nav-bar-menu__mega:where(:has([data-sgs-mega-panel] :focus-visible), [data-sgs-nav-has-focus]) > .sgs-nav-bar-menu__box';
$check( $has( $member( $flat, $pointer ), '#333333' ), '5. the hover border holds while the pointer is in the panel: ' . $flat );
$check( $has( $member( $flat, $pointer . '::before' ), '#222222' ), '5. the hover background holds while the pointer is in the panel' );
$check( $has( $member( $flat, $keys ), '#333333' ) && $has( $member( $flat, $keys . '::before' ), '#222222' ), '5. both hold while the keyboard is in the panel' );
$check( $has( $member( $flat, $keys ), '#444444' ), '5. a smaller device\'s own hover border holds too' );
$check( ! preg_match( '/__mega[^{}]*\{[^}]*(?<![-\w])color:#111111/', $flat ), '5. the words keep their own hover' );
$dropdown = ':where(:root:not(.sgs-touch-input)) .u :where(.sgs-nav-bar-menu__submenu-root):hover > .sgs-nav-bar-menu__box';
$check( $has( $member( $flat, $dropdown ), 'color:#111111' ), '5. a dropdown item\'s words do hold while the pointer is in its list' );

// A sweep line holds in the panel too: the band stays slid in.
$sweep = preg_replace( '/\s+/', ' ', sgs_nav_shared_item_state_css( $hold_attrs, '.u', 'sgs-nav-bar-menu', array( 'itemBorderHoverTreatment' => 'sweep' ) ) );
$check( $has( $member( $sweep, $pointer . '::after' ), 'background-position:' ) && $has( $member( $sweep, $keys . '::after' ), 'background-position:' ), '6. a sweep line holds while the pointer or the keyboard is in a mega panel: ' . $sweep );
$check( $has( $member( $sweep, $dropdown . '::after' ), 'background-position:' ), '6. and while the pointer is in a dropdown list' );

echo $failures ? "\n$failures of $checks checks FAILED\n" : "OK: all $checks checks passed\n";
exit( $failures ? 1 : 0 );
