<?php
/**
 * Tests: the border hover gradient of sgs/buybox's `main` photo and `thumb` slots reaches the page, like the hover
 * colour beside it (R258). A slot's gradient pair paints through the shared border assembler: the resting gradient
 * as a ring, the hover gradient as the ring's hover paint.
 *
 * Run with:
 *   vendor/bin/phpunit --filter BuyboxBorderHoverGradientTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxBorderHoverGradientTest extends TestCase {

	private const SIDES = array( 'top' => '3px', 'right' => '3px', 'bottom' => '3px', 'left' => '3px' );
	private const REST  = 'linear-gradient(90deg,#111111,#222222)';
	private const HOVER = 'linear-gradient(90deg,#abcdef,#fedcba)';

	private function render( array $attrs ): string {
		return BuyboxSnapshotTest::render_fixture( 'standard', array_merge( array( 'buyboxLayout' => 'configurator' ), $attrs ), null, array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ) );
	}

	/** @return array<string,array{0:string}> */
	public static function slots(): array {
		return array(
			'main'  => array( 'main' ),
			'thumb' => array( 'thumb' ),
		);
	}

	/** @dataProvider slots */
	public function test_the_hover_gradient_changes_what_the_page_prints( string $slot ): void {
		$base = array(
			$slot . 'BorderWidth'          => self::SIDES,
			$slot . 'BorderColourGradient' => self::REST,
		);
		$rest  = $this->render( $base );
		$hover = $this->render( array_merge( $base, array( $slot . 'BorderColourHoverGradient' => self::HOVER ) ) );
		$this->assertNotSame( $rest, $hover, 'the hover gradient changed nothing the page prints' );
		$this->assertStringContainsString( '#abcdef', $hover, 'the page does not carry the hover gradient' );
		$this->assertStringNotContainsString( '#abcdef', $rest, 'the gradient is already there without the setting (weak test)' );
		$this->assertStringContainsString( ':hover::before{background:' . self::HOVER . ';}', $hover, 'the hover gradient is not the ring paint on hover' );
		$this->assertStringContainsString( 'padding:3px;background:' . self::REST, $hover, 'the resting ring is not as wide as the slot border' );
	}

	/** @dataProvider slots */
	public function test_the_resting_gradient_paints_without_a_hover_gradient( string $slot ): void {
		$on = $this->render(
			array(
				$slot . 'BorderWidth'          => self::SIDES,
				$slot . 'BorderColourGradient' => self::REST,
			)
		);
		$this->assertStringContainsString( 'background:' . self::REST, $on, 'the resting gradient is not printed' );
	}

	/** @dataProvider slots */
	public function test_a_flat_hover_colour_is_untouched( string $slot ): void {
		$on = $this->render(
			array(
				$slot . 'BorderWidth'      => self::SIDES,
				$slot . 'BorderColour'     => '#123456',
				$slot . 'BorderColourHover' => '#654321',
			)
		);
		$this->assertStringContainsString( 'border-color:#123456', $on );
		$this->assertStringContainsString( 'border-color:#654321', $on );
		$this->assertStringNotContainsString( '::before{content', $on, 'a flat border grew a ring' );
	}
}
