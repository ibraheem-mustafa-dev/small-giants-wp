<?php
/**
 * The help note and the '?' toggle on a choice-flow print a border width saved per device: the desktop width in the
 * element's own rule, and the tablet and mobile widths in their media rules (before border Task 4 part E the colour
 * writer printed the desktop list only, so a tablet or mobile width never reached the page).
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ChoiceFlowBorderTiersTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ChoiceFlowBorderTiersTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** One box of four equal sides. */
	private static function box( string $px ): array {
		return array_fill_keys( array( 'top', 'right', 'bottom', 'left' ), $px );
	}

	/** The block's scoped CSS for these attributes. */
	private function css( array $attrs ): string {
		$out = $this->render_block( 'sgs/choice-flow', $attrs );
		return (string) $out['css'];
	}

	/**
	 * @return array<string, array{0: string, 1: string}> Attribute prefix and a selector fragment.
	 */
	public static function parts(): array {
		return array(
			'help note'    => array( 'stageNote', '.sgs-choice-flow__summary-note' ),
			'info toggle'  => array( 'infoToggle', '.sgs-info-toggle' ),
		);
	}

	/**
	 * @dataProvider parts
	 */
	public function test_a_width_per_device_prints_in_its_own_media_rule( string $prefix, string $selector ): void {
		$css = $this->css(
			array(
				$prefix . 'BorderColour' => '#445566',
				$prefix . 'BorderWidth'  => array(
					'desktop' => self::box( '1px' ),
					'tablet'  => self::box( '3px' ),
					'mobile'  => self::box( '5px' ),
				),
			)
		);
		$this->assertMatchesRegularExpression( '/' . preg_quote( $selector, '/' ) . '\{[^}]*border-width:1px/', $css, 'the desktop width is in the element rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*1023[.0-9]*px[^{]*\{[^@]*' . preg_quote( $selector, '/' ) . '\{[^}]*border-width:3px/', $css, 'the tablet width is in the tablet media rule' );
		$this->assertMatchesRegularExpression( '/@media[^{]*767[.0-9]*px[^{]*\{[^@]*' . preg_quote( $selector, '/' ) . '\{[^}]*border-width:5px/', $css, 'the mobile width is in the mobile media rule' );
	}

	/** A width with no per-device values prints no media rule for the element. */
	public function test_a_single_width_prints_no_media_rule(): void {
		$css = $this->css(
			array(
				'stageNoteBorderColour' => '#445566',
				'stageNoteBorderWidth'  => self::box( '2px' ),
			)
		);
		$this->assertDoesNotMatchRegularExpression( '/@media[^{]*\{[^@]*summary-note\{[^}]*border-width/', $css );
	}
}
