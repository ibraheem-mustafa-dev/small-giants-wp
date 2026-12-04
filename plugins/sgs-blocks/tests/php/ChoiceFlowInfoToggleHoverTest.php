<?php
/**
 * The '?' toggle on a choice-flow option card (EC-LF-16) takes a hover glyph colour, a hover border colour and a ground
 * (resting, hover and the two gradients), painted through the shared colour helpers with the touch-safe hover rules. A block
 * that sets none of the new settings prints what it printed before: the glyph rule excludes the hover state and the
 * stylesheet's own dark hover stays.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ChoiceFlowInfoToggleHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ChoiceFlowInfoToggleHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private const TOGGLE = '.sgs-choice-flow--layout-showcase .sgs-info-toggle';

	/** The scoped CSS for these attributes, with the block's uid class replaced by UID. */
	private function css( array $attrs ): string {
		$out = $this->render_block( 'sgs/choice-flow', $attrs );
		return (string) preg_replace( '/sgs-choice-flow-[0-9a-f]{8}/', 'UID', $out['css'] );
	}

	/** The declarations of the first rule whose selector matches the regex, or null. */
	private function rule( string $css, string $selector_regex ): ?string {
		return 1 === preg_match( '/' . $selector_regex . '\{([^}]*)\}/', $css, $m ) ? $m[1] : null;
	}

	/** The declarations of the touch-guarded hover rule for the toggle (its selector list holds `.sgs-info-toggle:hover`). */
	private function hover_rule( string $css ): ?string {
		return 1 === preg_match( '/[^{}]*sgs-info-toggle:hover[^{}]*\{([^}]*)\}/', $css, $m ) ? $m[1] : null;
	}

	public function test_an_unset_toggle_prints_no_hover_rule_and_keeps_the_glyph_rule_off_the_hover_state(): void {
		$css = $this->css( array( 'infoToggleColour' => '#112233', 'infoToggleBorderColour' => '#445566' ) );
		$this->assertStringContainsString( 'color:#112233', (string) $this->rule( $css, preg_quote( self::TOGGLE, '/' ) . ':not\(:hover\):not\(:focus-visible\)' ), 'the resting glyph rule excludes the hover state' );
		$this->assertStringNotContainsString( 'sgs-info-toggle:hover', $css, 'no hover rule for the toggle' );
		$this->assertStringNotContainsString( 'sgs-info-toggle:focus-visible', $css );
		$this->assertStringNotContainsString( 'sgs-info-toggle{background', $css );
	}

	public function test_a_hover_glyph_colour_paints_on_hover_and_focus_inside_the_touch_guard(): void {
		$css = $this->css( array( 'infoToggleColour' => '#112233', 'infoToggleColourHover' => '#aabbcc' ) );
		$this->assertStringContainsString( 'color:#aabbcc', (string) $this->hover_rule( $css ) );
		$this->assertStringContainsString( ':where(:root:not(.sgs-touch-input))', $css, 'the hover rule sits inside the touch guard' );
		$this->assertMatchesRegularExpression( '/sgs-info-toggle:focus-visible[^{}]*\{color:#aabbcc;?\}/', $css );
		$this->assertStringContainsString( 'color:#112233', (string) $this->rule( $css, preg_quote( self::TOGGLE, '/' ) ), 'the resting glyph colour is still painted' );
	}

	public function test_a_hover_border_colour_paints_on_hover(): void {
		$css = $this->css( array( 'infoToggleBorderColour' => '#445566', 'infoToggleBorderColourHover' => '#778899' ) );
		$this->assertStringContainsString( 'border-color:#778899', (string) $this->hover_rule( $css ) );
		$this->assertMatchesRegularExpression( '/' . preg_quote( self::TOGGLE, '/' ) . '\{border-color:#445566;?\}/', $css );
	}

	public function test_the_ground_paints_resting_hover_and_gradient(): void {
		$css = $this->css(
			array(
				'infoToggleBg'              => '#010203',
				'infoToggleBgHover'         => '#040506',
				'infoToggleBgHoverGradient' => 'linear-gradient(#111,#222)',
			)
		);
		$this->assertStringContainsString( 'background-color:#010203', (string) $this->rule( $css, preg_quote( self::TOGGLE, '/' ) ), 'the resting ground' );
		$this->assertStringContainsString( 'background-image:linear-gradient(#111,#222)', (string) $this->hover_rule( $css ), 'the hover gradient' );
	}

	public function test_a_hover_ground_colour_paints_on_hover(): void {
		$css = $this->css( array( 'infoToggleBgHover' => '#040506' ) );
		$this->assertStringContainsString( 'background-color:#040506', (string) $this->hover_rule( $css ) );
	}

	public function test_a_resting_ground_with_no_hover_value_keeps_off_the_hover_state(): void {
		$css = $this->css( array( 'infoToggleBg' => '#010203' ) );
		$this->assertStringContainsString( 'background-color:#010203', (string) $this->rule( $css, preg_quote( self::TOGGLE, '/' ) . ':not\(:hover\):not\(:focus-visible\)' ) );
		$this->assertStringNotContainsString( 'sgs-info-toggle:hover', $css, 'the stylesheet own dark hover stays' );
	}

	public function test_an_unset_block_prints_no_toggle_rule_at_all(): void {
		$css = $this->css( array() );
		$this->assertStringNotContainsString( 'sgs-info-toggle', $css );
	}
}
