<?php
/**
 * sgs/button: the circle behind the icon takes its own border and hover border colour, and a setting chooses whether a
 * hover slide moves the icon inside the circle or the whole circle.
 *
 * Run with: vendor/bin/phpunit --filter ButtonIconCircleBorderTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ButtonIconCircleBorderTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $extra ): string {
		$out = $this->render_block( 'sgs/button', array_merge( array( 'label' => 'Go', 'icon' => 'arrow-right' ), $extra ) );
		return $out['css'];
	}

	public function test_a_border_draws_the_circle_and_its_hover_colour(): void {
		$css = $this->css(
			array(
				'iconShapeBorderWidth'       => array( 'top' => '1px', 'right' => '1px', 'bottom' => '1px', 'left' => '1px' ),
				'iconShapeBorderColour'      => '#ffffff66',
				'iconShapeBorderColourHover' => '#D8CA50',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-button__icon\{[^}]*border-radius:50%[^}]*border-style:solid;border-width:1px[^}]*border-color:#ffffff66/', $css );
		$this->assertMatchesRegularExpression( '/:hover[^{]*\.sgs-button__icon[^{]*\{[^}]*border-color:#D8CA50/i', $css );
	}

	public function test_an_unset_circle_prints_no_circle_rule(): void {
		$this->assertStringNotContainsString( 'border-radius:50%', $this->css( array() ) );
	}

	public function test_the_slide_moves_the_glyph_unless_set_to_the_circle(): void {
		$filled = array( 'iconBackground' => '#000000' );
		$this->assertStringContainsString( '--sgs-icon-glyph-x', $this->css( $filled ) );
		$this->assertStringNotContainsString( '--sgs-icon-glyph-x', $this->css( $filled + array( 'iconSlideMoves' => 'circle' ) ) );
	}
}
