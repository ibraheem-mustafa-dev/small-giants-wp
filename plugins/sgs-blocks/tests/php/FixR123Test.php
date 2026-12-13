<?php
/**
 * R123: a horizontal timeline whose date ring grows on hover (sgsMotion `date` hover scale) is a shadow-bleed band
 * (`--sgs-bleed-band: 1`, padding cancelled by an equal negative margin, as post-grid, gallery and trustpilot), so the
 * `overflow-x:auto` list does not clip the grown ring.
 *
 * The band's CSS may come from the block stylesheet or from the instance's scoped CSS; the test reads both.
 *
 * Run: php vendor/bin/phpunit --filter FixR123Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class FixR123Test extends TestCase {
	use BlockHarnessRenderTrait;

	public function test_a_horizontal_timeline_with_a_ring_hover_scale_declares_a_bleed_band_on_its_list(): void {
		$out = $this->render_block(
			'sgs/timeline',
			array(
				'orientation' => 'horizontal',
				'entries'     => array( array( 'date' => '2020', 'title' => 'Opened', 'description' => 'x', 'icon' => '', 'image' => 0 ) ),
				'sgsMotion'   => array( 'v' => 1, 'elements' => array( 'date' => array( 'hover' => array( 'state' => array( 'source' => 'self', 'values' => array( 'scale' => 1.12 ) ) ) ) ) ),
			)
		);
		$scss = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/timeline/style.scss' );
		$all  = $out['css'] . "\n" . $scss;
		preg_match_all( '/([^{}]*)\{([^{}]*--sgs-bleed-band:\s*1[^{}]*)\}/', $all, $m, PREG_SET_ORDER );
		$on_list = array_filter( $m, static fn( $r ) => str_contains( $r[1], 'sgs-timeline__list' ) || str_contains( $r[1], '&__list' ) );
		$this->assertNotEmpty( $on_list, 'the timeline list declares no shadow-bleed band (--sgs-bleed-band: 1); its overflow-x:auto clips the date ring scaled to 1.12 on hover' );
	}
}
