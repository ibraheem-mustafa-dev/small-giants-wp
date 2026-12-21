<?php
/**
 * Standalone runner for sgs/cart badgeLetterSpacing (+ badgeLetterSpacingUnit): the item-count badge's letter
 * spacing per device, printed on `.sgs-cart__badge` by src/blocks/cart/render-scoped-css.php through
 * sgs_typography_css_rule() (prefix badge). Unset prints nothing; a value prints in its unit; a pill trigger
 * whose count is plain text keeps the label's spacing; block.json declares the setting and the badge part maps
 * it; the inspector's badge text panel offers the control.
 *
 * The cart render needs WooCommerce, so the scoped-CSS partial runs in a child process with the shared helpers.
 *
 * Run: php plugins/sgs-blocks/tests/php/run-cart-badge-letter-spacing-standalone.php
 * Exits 1 on any failure.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// CLI test harness (not shipped code).
// phpcs:disable

$root = dirname( __DIR__, 2 );
$pass = 0;
$fail = 0;
function ok( bool $cond, string $label ): void {
	global $pass, $fail;
	if ( $cond ) {
		++$pass;
		echo "PASS  $label\n";
	} else {
		++$fail;
		echo "FAIL  $label\n";
	}
}

/**
 * The scoped CSS the cart partial builds for these attributes and trigger style.
 */
function cart_css( string $root, array $attributes, string $style = 'icon' ): string {
	$script = tempnam( sys_get_temp_dir(), 'sgscart' );
	$block  = json_decode( (string) file_get_contents( $root . '/src/blocks/cart/block.json' ), true );
	$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
		. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
		. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
		. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
		. ' $attributes = ' . var_export( $attributes, true ) . ';'
		. ' $sel = ".sgs-cart-x"; $uid = "sgs-cart-x"; $has_panel = false; $badge_colour = ""; $badge_text_colour = ""; $scoped_css = array();'
		. ' $trigger_tiers = array( "lg" => ' . var_export( $style, true ) . ', "md" => ' . var_export( $style, true ) . ', "sm" => ' . var_export( $style, true ) . ' );'
		. ' $trigger_style = ' . var_export( $style, true ) . '; $pill_word_off = array(); $trigger_mixed = false; $trigger_has_pill = ' . var_export( 'pill' === $style, true ) . '; $trigger_ranges = array( "pill" => array(), "icon" => array() );'
		. ' require ' . var_export( $root . '/src/blocks/cart/render-scoped-css.php', true ) . ';'
		. ' echo implode( "\n", array_filter( $scoped_css ) );';
	file_put_contents( $script, $code );
	$out = (string) shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
	@unlink( $script );
	return $out;
}

$json  = json_decode( (string) file_get_contents( $root . '/src/blocks/cart/block.json' ), true );
$attrs = $json['attributes'] ?? array();

// Declared the way the pill's letter spacing is: a per-device object, empty by default, with a unit companion.
ok( 'object' === ( $attrs['badgeLetterSpacing']['type'] ?? '' ), 'block.json declares badgeLetterSpacing as an object' );
ok( array() === ( $attrs['badgeLetterSpacing']['default'] ?? null ), 'badgeLetterSpacing is empty by default, so no site changes' );
ok( 'string' === ( $attrs['badgeLetterSpacingUnit']['type'] ?? '' ) && 'em' === ( $attrs['badgeLetterSpacingUnit']['default'] ?? null ), 'badgeLetterSpacingUnit is a string defaulting to em, like pillLetterSpacingUnit' );
ok( 'badgeLetterSpacing' === ( $json['supports']['sgs']['elements']['badge']['attrMap']['css:letter-spacing'] ?? '' ), 'the badge element maps css:letter-spacing to badgeLetterSpacing' );

// The inspector's "Count badge text" panel offers it.
$edit = (string) file_get_contents( $root . '/src/blocks/cart/edit.js' );
ok( 1 === preg_match( '/prefix="badge"\s+showWeight\s+showStyle=\{ false \}\s+showLineHeight=\{ false \}\s+showLetterSpacing\s*\/>/', $edit ), 'the badge text panel shows the letter spacing control' );

// Printed on the badge, only when set.
ok( false === strpos( cart_css( $root, array() ), 'letter-spacing' ), 'unset: the badge prints no letter-spacing' );
ok( false === strpos( cart_css( $root, array( 'badgeLetterSpacing' => array() ) ), 'letter-spacing' ), 'an empty badgeLetterSpacing prints no letter-spacing' );
$set = cart_css( $root, array( 'badgeLetterSpacing' => array( 'desktop' => 1 ), 'badgeLetterSpacingUnit' => 'px' ) );
ok( false !== strpos( $set, '.sgs-cart-x .sgs-cart__badge{' ) && 1 === preg_match( '/\.sgs-cart__badge\{[^}]*letter-spacing:1px;/', $set ), 'a value of 1 with unit px prints letter-spacing:1px on the badge' );
$em = cart_css( $root, array( 'badgeLetterSpacing' => array( 'desktop' => 0.05 ) ) );
ok( 1 === preg_match( '/\.sgs-cart__badge\{[^}]*letter-spacing:0\.05em;/', $em ), 'with the default unit the value prints in em' );
$tier = cart_css( $root, array( 'badgeLetterSpacing' => array( 'desktop' => 1, 'mobile' => 2 ), 'badgeLetterSpacingUnit' => 'px' ) );
ok( 1 === preg_match( '/@media[^{]*767\.98px[^{]*\{[^{}]*\.sgs-cart__badge\{[^}]*letter-spacing:2px;/', $tier ), 'a mobile value prints inside the mobile media query' );
// A pill trigger whose count is plain text takes the pill label's own type, so the badge rule stays out; a bubble count keeps it.
ok( false === strpos( cart_css( $root, array( 'badgeLetterSpacing' => array( 'desktop' => 1 ), 'pillCountStyle' => 'plain' ), 'pill' ), 'letter-spacing' ), 'a plain pill count keeps the label letter spacing' );
ok( false !== strpos( cart_css( $root, array( 'badgeLetterSpacing' => array( 'desktop' => 1 ), 'pillCountStyle' => 'bubble' ), 'pill' ), 'letter-spacing:1em' ), 'a pill bubble count takes the badge letter spacing' );
ok( false === strpos( cart_css( $root, array( 'badgeLetterSpacing' => array( 'desktop' => '1;}body{display:none' ) ) ), 'display:none' ), 'an unsafe value cannot break out of the rule' );

echo "\n$pass passed, $fail failed\n";
exit( $fail > 0 ? 1 : 0 );
