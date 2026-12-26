<?php
/**
 * Tests: a carousel's arrow drawing takes half the arrow's size, or its own size where `arrowIconSize` sets one.
 *
 * Runs the real `sgs_carousel_controls_css()` with the QA harness's WordPress stand-ins (scripts/qa/lib/wp-stubs.php).
 *
 * Run with:
 *   vendor/bin/phpunit --no-configuration --bootstrap tests/php/bootstrap.php tests/php/CarouselArrowIconSizeTest.php
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

#[\PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses]
final class CarouselArrowIconSizeTest extends TestCase {

	protected function setUp(): void {
		$dir = dirname( __DIR__, 2 );
		if ( ! defined( 'ABSPATH' ) ) {
			define( 'ABSPATH', $dir . '/' );
		}
		require_once $dir . '/scripts/qa/lib/wp-stubs.php';
		require_once $dir . '/includes/render-helpers.php';
		require_once $dir . '/includes/helpers-carousel-dots.php';
	}

	public function test_the_drawing_is_half_the_arrow_until_its_own_size_is_set(): void {
		$parts = array( 'arrows' => array( '.a__arrow' ) );
		$half  = sgs_carousel_controls_css( array( 'arrowSize' => array( 'desktop' => '42px' ) ), '.x', $parts );
		$this->assertStringContainsString( '--sgs-carousel-arrow-icon:calc(42px / 2)', $half );
		$this->assertStringNotContainsString( '15px', $half );

		$own = sgs_carousel_controls_css(
			array(
				'arrowSize'     => array( 'desktop' => '42px' ),
				'arrowIconSize' => array( 'desktop' => '15px' ),
			),
			'.x',
			$parts
		);
		// The later rule of the same selector wins.
		$this->assertGreaterThan( strpos( $own, '--sgs-carousel-arrow-icon:calc(42px / 2)' ), strpos( $own, '--sgs-carousel-arrow-icon:15px' ) );
	}
}
