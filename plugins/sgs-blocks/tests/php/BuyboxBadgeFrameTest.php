<?php
/**
 * Tests: a corner saving badge counts its offset from inside the photo frame's border. The frame and the badge are
 * siblings, so the stylesheet default and the `main` slot's border widths reach the gallery column as custom properties.
 *
 * Run with:
 *   vendor/bin/phpunit --filter BuyboxBadgeFrameTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BuyboxSnapshotTest.php';

final class BuyboxBadgeFrameTest extends TestCase {

	private function render( array $attrs ): string {
		return BuyboxSnapshotTest::render_fixture( 'standard', array_merge( array( 'buyboxLayout' => 'configurator', 'gallerySavingBadge' => true ), $attrs ), null, array( 'meta' => array( '_sgs_pack_size_axis' => 'pa_size' ) ) );
	}

	public function test_the_stylesheet_offsets_add_the_frames_border(): void {
		$css = str_replace( "\r", '', (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/buybox/style.css' ) );
		foreach ( array( 'top', 'right', 'bottom', 'left' ) as $side ) {
			$this->assertStringContainsString( '--sgs-buybox-frame-' . $side . ': 1px;', $css );
			$this->assertStringContainsString( $side . ': calc(18px + var(--sgs-buybox-frame-' . $side . '));', $css );
		}
	}

	public function test_a_saved_frame_border_reaches_the_column_per_device(): void {
		$html = $this->render(
			array(
				'mainBorderWidth' => array(
					'desktop' => array( 'top' => '2px', 'right' => '3px', 'bottom' => '2px', 'left' => '3px' ),
					'mobile'  => array( 'top' => '4px' ),
				),
			)
		);
		$this->assertStringContainsString( '.sgs-buybox__gallery-col{--sgs-buybox-frame-top:2px;--sgs-buybox-frame-right:3px;--sgs-buybox-frame-bottom:2px;--sgs-buybox-frame-left:3px;}', $html );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\.sgs-buybox__gallery-col\{--sgs-buybox-frame-top:4px;--sgs-buybox-frame-right:3px;/', $html );
	}

	public function test_a_border_style_of_none_counts_as_no_border(): void {
		$html = $this->render( array( 'mainBorderWidth' => '2px', 'mainBorderStyle' => 'none' ) );
		$this->assertStringContainsString( '.sgs-buybox__gallery-col{--sgs-buybox-frame-top:0px;--sgs-buybox-frame-right:0px;--sgs-buybox-frame-bottom:0px;--sgs-buybox-frame-left:0px;}', $html );
	}

	public function test_no_border_setting_leaves_the_stylesheet_default(): void {
		$this->assertStringNotContainsString( '--sgs-buybox-frame-', $this->render( array() ) );
	}
}
