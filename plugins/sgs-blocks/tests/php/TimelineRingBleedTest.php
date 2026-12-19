<?php
/**
 * A horizontal timeline whose date ring scales up on hover carries the shadow-bleed band on its list (src/blocks/timeline/render.php),
 * so the list's `overflow-x:auto` does not clip the grown ring; any other timeline keeps its list as it was.
 *
 * Run: php vendor/bin/phpunit --filter TimelineRingBleedTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class TimelineRingBleedTest extends TestCase {
	use BlockHarnessRenderTrait;

	private function css( string $orientation, ?array $state ): string {
		$attrs = array(
			'orientation' => $orientation,
			'entries'     => array( array( 'date' => '2020', 'title' => 'Opened', 'description' => 'x', 'icon' => '', 'image' => 0 ) ),
		);
		if ( null !== $state ) {
			$attrs['sgsMotion'] = array( 'v' => 1, 'elements' => array( 'date' => array( 'hover' => array( 'state' => array_merge( array( 'source' => 'self' ), $state ) ) ) ) );
		}
		return $this->render_block( 'sgs/timeline', $attrs )['css'];
	}

	private function band_on_list( string $css ): bool {
		return 1 === preg_match( '/sgs-timeline__list\{[^{}]*--sgs-bleed-band:1[^{}]*\}/', $css );
	}

	public function test_the_band_is_on_the_list_with_its_padding_and_equal_negative_margin(): void {
		$css = $this->css( 'horizontal', array( 'values' => array( 'scale' => 1.12 ) ) );
		$this->assertTrue( $this->band_on_list( $css ) );
		$this->assertMatchesRegularExpression( '/sgs-timeline__list\{padding-block:var\(--sgs-shadow-bleed-top[^{}]*margin-block:calc\(-1 \* var\(--sgs-shadow-bleed-top/', $css );
	}

	public function test_the_row_also_pads_its_inline_sides_by_the_ring_growth_so_the_first_and_last_ring_are_not_clipped_sideways(): void {
		$css = $this->css( 'horizontal', array( 'values' => array( 'scale' => 1.12 ) ) );
		$room = 'calc\\(var\\(--sgs-date-ring-size,3rem\\) \\* 0\\.06 \\+ 2px\\)';
		$this->assertMatchesRegularExpression( '/sgs-timeline__list\{[^{}]*padding-inline:' . $room . ';margin-inline:calc\(-1 \* ' . $room . '\);scroll-padding-inline:' . $room . ';\}/', $css );
		$bigger = $this->css( 'horizontal', array( 'values' => array( 'scale' => 1.5 ) ) );
		$this->assertStringContainsString( 'padding-inline:calc(var(--sgs-date-ring-size,3rem) * 0.25 + 2px)', $bigger, 'the room follows the scale' );
	}

	public function test_a_scale_set_for_one_device_tier_alone_puts_the_band_on_the_list(): void {
		$this->assertTrue( $this->band_on_list( $this->css( 'horizontal', array( 'devices' => array( 'tablet' => array( 'scale' => 1.2 ) ) ) ) ) );
	}

	public function test_no_ring_scale_a_scale_of_one_or_a_vertical_timeline_has_no_band(): void {
		$this->assertFalse( $this->band_on_list( $this->css( 'horizontal', null ) ) );
		$this->assertFalse( $this->band_on_list( $this->css( 'horizontal', array( 'values' => array( 'scale' => 1 ) ) ) ) );
		$this->assertFalse( $this->band_on_list( $this->css( 'horizontal', array( 'values' => array( 'opacity' => 0.8 ) ) ) ) );
		$this->assertFalse( $this->band_on_list( $this->css( 'vertical', array( 'values' => array( 'scale' => 1.12 ) ) ) ) );
		$this->assertStringNotContainsString( 'padding-inline', $this->css( 'horizontal', array( 'values' => array( 'scale' => 1 ) ) ), 'no ring growth, no inline room' );
	}
}
