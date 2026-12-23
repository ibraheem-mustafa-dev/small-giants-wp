<?php
/**
 * The drawer panel's text hover colour hangs on the panel's inner box, never on the panel `<dialog>` itself: a modal
 * <dialog> counts as hovered while the pointer is anywhere on the page (its ::backdrop is part of it), so a
 * `.sgs-cart__panel:hover` colour rule painted the drawer's text whenever the drawer was open (Eye Care cart drawer).
 *
 * The cart render needs WooCommerce, which the block harness lacks, so this runs the cart's scoped-CSS partial
 * (src/blocks/cart/render-scoped-css.php) in a child process with the shared helpers loaded, as CartPanelSurfaceTest does.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter CartPanelTextHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CartPanelTextHoverTest extends TestCase {

	/**
	 * The scoped CSS the cart partial builds for these attributes, the block scoped to `.sgs-cart-x`.
	 *
	 * @param array<string, mixed> $attributes Block attributes.
	 */
	private function cart_css( array $attributes ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgstxt' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/scripts/qa/lib/motion-targets-stubs.php', true ) . ';'
			. ' require ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' $attributes = ' . var_export( $attributes, true ) . ';'
			. ' $sel = ".sgs-cart-x"; $uid = "sgs-cart-x"; $has_panel = true; $effective_mode = "drawer"; $badge_colour = ""; $badge_text_colour = ""; $scoped_css = array();'
			. ' $panel_bg_slug = "base"; $panel_text_slug = "contrast";'
			. ' $free_delivery_fill_colour = ""; $free_delivery_track_colour = "";'
			. ' $sgs_cart_tier_keys = array( "desktop", "tablet", "mobile" ); $sgs_cart_tier_media = array( "desktop" => "", "tablet" => "@media (max-width:1023.98px)", "mobile" => "@media (max-width:767.98px)" );'
			. ' $sgs_cart_tier_ranges = array( "desktop" => "(min-width:1024px)", "tablet" => "(min-width:768px) and (max-width:1023.98px)", "mobile" => "(max-width:767.98px)" );'
			. ' $trigger_tiers = array( "lg" => "icon", "md" => "icon", "sm" => "icon" ); $trigger_mixed = false; $trigger_has_pill = false; $trigger_ranges = array( "pill" => array(), "icon" => array() );'
			. ' require ' . var_export( $root . '/src/blocks/cart/render-scoped-css.php', true ) . ';'
			. ' echo implode( "\n", array_filter( $scoped_css ) );';
		file_put_contents( $script, $code );
		try {
			return (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	public function test_panel_text_hover_paints_on_the_inner_box_not_the_dialog(): void {
		$css = $this->cart_css( array( 'panelTextColourHover' => '#13579b' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart-x\.sgs-cart__panel > \.sgs-cart__panel-inner:hover\{color:#13579b\}/', $css, 'the hover colour is the draft value, on the inner box' );
		$this->assertMatchesRegularExpression( '/\.sgs-cart-x\.sgs-cart__panel > \.sgs-cart__panel-inner:focus-visible\{color:#13579b\}/', $css, 'and on its keyboard focus' );
		$this->assertStringNotContainsString( '.sgs-cart__panel:hover', $css, 'never on the dialog itself, which a backdrop pointer hovers' );
	}

	public function test_no_panel_text_hover_colour_prints_no_hover_rule(): void {
		$css = $this->cart_css( array() );
		$this->assertStringNotContainsString( '.sgs-cart__panel-inner:hover', $css, 'control: nothing set, nothing printed' );
		$this->assertStringNotContainsString( '.sgs-cart__panel:hover', $css );
	}

	public function test_the_rest_colour_stays_on_the_panel(): void {
		$css = $this->cart_css( array( 'panelTextColourHover' => '#13579b' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-cart-x\.sgs-cart__panel\{color:/', $css, 'control: the resting text colour is still on the panel, so the whole drawer inherits it' );
	}
}
