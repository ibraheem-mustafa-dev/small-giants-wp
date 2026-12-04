<?php
/**
 * Tests: a radius stored as one length per device ({desktop:'4px', tablet:'2px'}) paints on every device through the
 * shared border assembler, as it does through the nav drawer's close box.
 *
 * Run with:
 *   vendor/bin/phpunit --filter BorderRadiusTierStringTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

/**
 * The tablet and mobile radius of sgs_border_radius_tiers().
 */
final class BorderRadiusTierStringTest extends TestCase {

	/**
	 * Load the helpers under test.
	 */
	protected function setUp(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-css-safety.php';
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-box.php';
	}

	/**
	 * A length stored for a smaller device is every corner of that device.
	 */
	public function test_a_length_per_device_is_every_corner(): void {
		$tiers = sgs_border_radius_tiers( array( 'borderRadius' => array( 'desktop' => '4px', 'tablet' => '2px', 'mobile' => '0' ) ) );
		$this->assertSame( '4px', $tiers['base'] );
		$this->assertSame( '2px', $tiers['tablet']['topLeft'] );
		$this->assertSame( '2px', $tiers['tablet']['bottomRight'] );
		$this->assertSame( '0px', $tiers['mobile']['topRight'] );
	}

	/**
	 * A corner object per device and an empty device are read as before.
	 */
	public function test_corner_objects_and_empty_devices_are_unchanged(): void {
		$tiers = sgs_border_radius_tiers( array( 'borderRadius' => array( 'desktop' => '4px', 'tablet' => array( 'topLeft' => '8px' ) ) ) );
		$this->assertSame( array( 'topLeft' => '8px' ), $tiers['tablet'] );
		$this->assertSame( array(), $tiers['mobile'] );
		$bad = sgs_border_radius_tiers( array( 'borderRadius' => array( 'tablet' => '1px;}' ) ) );
		$this->assertSame( array(), $bad['tablet'] );
	}
}
