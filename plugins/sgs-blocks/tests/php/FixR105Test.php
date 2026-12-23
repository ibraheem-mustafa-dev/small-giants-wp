<?php
/**
 * R105: the mega panel's drawer aside card has its own hover shadow (drawerCardShadowHover + drawerCardShadowColourHover),
 * so Fill stops writing the draft's mobile-drawer card shadow onto the shared mega aside (asideShadowHover). Printed by
 * sgs_mega_panel_drawer_hover_css (includes/mega-panel-drawer-extras-css.php) on the drawer aside selector, behind the
 * touch guard like the lift and tilt. Unset prints nothing new.
 *
 * `drawerCardWholeLink` stretches the card's own link button over the drawer card (sgs_mega_panel_drawer_card_whole_link_css),
 * off by default and never printed for the desktop aside.
 *
 * Run: php vendor/bin/phpunit --filter FixR105Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FixR105Test extends TestCase {

	private function css( array $attributes, string $fn = 'sgs_mega_panel_drawer_hover_css', string $tail = ', ".row", ".aside"' ): string {
		$root   = dirname( __DIR__, 2 );
		$script = tempnam( sys_get_temp_dir(), 'sgsmh' );
		$code   = '<?php define( "ABSPATH", "/" ); error_reporting( E_ERROR | E_PARSE );'
			. ' require ' . var_export( $root . '/scripts/qa/lib/wp-stubs.php', true ) . ';'
			. ' foreach ( glob( ' . var_export( $root . '/includes/helpers-*.php', true ) . ' ) as $f ) { require_once $f; }'
			. ' require_once ' . var_export( $root . '/includes/render-helpers.php', true ) . ';'
			. ' require_once ' . var_export( $root . '/includes/mega-panel-drawer-extras-css.php', true ) . ';'
			. ' echo json_encode( ' . $fn . '( ' . var_export( $attributes, true ) . $tail . ' ) );';
		file_put_contents( $script, $code );
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $script ) . ' 2>&1' );
			$dec = json_decode( $out, true );
			return is_string( $dec ) ? $dec : ( is_array( $dec ) ? implode( ';', $dec['normal'] ) . '|' . implode( ';', $dec['hover'] ) : $out );
		} finally {
			@unlink( $script ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
	}

	public function test_drawer_card_hover_shadow_prints_on_the_drawer_aside(): void {
		// A raw shape takes the separate colour (a preset slug is self-contained and ignores it, shown below).
		$css = $this->css( array( 'drawerCardShadowHover' => '0 10px 30px 0', 'drawerCardShadowColourHover' => '#1E2A3C' ) );
		$this->assertMatchesRegularExpression( '/\.aside:hover[^{]*\{[^}]*box-shadow:/', $css, 'drawerCardShadowHover prints no box-shadow on the drawer aside hover; got: ' . substr( $css, 0, 200 ) );
		$this->assertStringContainsString( '#1E2A3C', $css, 'drawerCardShadowColourHover is not applied to the hover shadow' );
		$this->assertStringContainsString( ':has(:focus-visible)', $css, 'keyboard focus inside the card takes the same hover shadow' );
		$this->assertStringContainsString( 'transition:box-shadow', $css, 'the shadow eases in over the drawer hover duration' );
	}

	public function test_a_preset_slug_prints_its_own_variable_and_the_lift_shares_one_transition(): void {
		$css = $this->css( array( 'drawerCardShadowHover' => 'lg', 'drawerCardHoverLift' => 4 ) );
		$this->assertStringContainsString( 'var(--wp--preset--shadow--lg)', $css );
		$this->assertStringContainsString( 'translateY(-4px)', $css );
		$this->assertMatchesRegularExpression( '/\.aside\{transition:transform [^;]*,rotate [^;]*,box-shadow [^;]*;\}/', $css, 'lift, tilt and shadow share one transition list on the aside' );
	}

	public function test_the_resting_shadow_comes_from_its_own_pair_and_unset_is_empty(): void {
		$set = $this->css( array( 'drawerCardShadow' => '0 4px 12px 0', 'drawerCardShadowColour' => '#112233' ), 'sgs_mega_panel_drawer_card_shadow', '' );
		$this->assertStringContainsString( 'box-shadow:0px 4px 12px 0px #112233', $set, 'resting shape and colour compose into one box-shadow' );
		$this->assertSame( '|', $this->css( array( 'drawerCardHoverLift' => 3 ), 'sgs_mega_panel_drawer_card_shadow', '' ), 'control: no shadow attribute set prints nothing' );
	}

	public function test_control_the_existing_lift_still_prints_and_unset_prints_no_shadow(): void {
		$css = $this->css( array( 'drawerCardHoverLift' => 4 ) );
		$this->assertStringContainsString( 'translateY(-4px)', $css, 'control: the existing card lift prints' );
		$this->assertStringNotContainsString( 'box-shadow', $css );
	}
	public function test_the_whole_card_link_stretches_the_card_button_over_the_card_when_on(): void {
		$css = $this->css( array( 'drawerCardWholeLink' => true ), 'sgs_mega_panel_drawer_card_whole_link_css', ', ".aside"' );
		$this->assertStringContainsString( '.aside{position:relative;}', $css, 'the card is the cover\'s containing block' );
		$this->assertStringContainsString( '.aside a.sgs-button::after{content:"";position:absolute;inset:0;z-index:2;}', $css, 'the link button covers the card' );
		$this->assertStringContainsString( ':has(a.sgs-button){position:static;}', $css, 'only the wrappers that hold the button stop being positioned' );
		$this->assertStringContainsString( ':where(:root:not(.sgs-touch-input)) .aside a.sgs-button:hover{transform:none}', $css, 'the link takes no transform of its own on hover, which would shrink the cover (through the shared touch-guarded hover rule)' );
		$this->assertStringContainsString( '.aside a.sgs-button:focus-visible{transform:none}', $css, 'nor on keyboard focus' );
	}

	public function test_the_whole_card_link_is_off_unless_switched_on(): void {
		$this->assertSame( '', $this->css( array(), 'sgs_mega_panel_drawer_card_whole_link_css', ', ".aside"' ), 'control: unset prints nothing' );
		$this->assertSame( '', $this->css( array( 'drawerCardWholeLink' => false ), 'sgs_mega_panel_drawer_card_whole_link_css', ', ".aside"' ), 'control: false prints nothing' );
	}

	public function test_the_link_nudge_moves_the_icon_not_the_link_when_the_card_is_one_link(): void {
		$off = $this->css( array( 'drawerCardLinkShiftHover' => 6 ) );
		$on  = $this->css( array( 'drawerCardLinkShiftHover' => 6, 'drawerCardWholeLink' => true ) );
		$this->assertMatchesRegularExpression( '/\.sgs-button:nth-last-child\(1 of :not\(\.sgs-block-link-overlay\)\)[,{:]/', $off, 'control: without the switch the link button itself moves' );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-button:nth-last-child\(1 of :not\(\.sgs-block-link-overlay\)\)[,{:]/', $on, 'with the switch the link button takes no transform' );
		$this->assertStringContainsString( '.sgs-button:nth-last-child(1 of :not(.sgs-block-link-overlay)) .sgs-button__icon', $on, 'its icon moves instead' );
	}
}
