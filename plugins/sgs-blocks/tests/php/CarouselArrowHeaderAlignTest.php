<?php
/**
 * The header arrow row's space between its arrows (arrowHeaderSpacing) and where it sits along the track (arrowHeaderAlign, per
 * device). Unset, the row prints nothing extra and stays at
 * the end edge (src/shared/carousel/arrows-row.css); a chosen edge replaces both inline insets and the translate, per device.
 *
 * Run with: vendor/bin/phpunit --filter CarouselArrowHeaderAlignTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CarouselArrowHeaderAlignTest extends TestCase {

	protected function setUp(): void {
		require_once dirname( __DIR__, 2 ) . '/includes/helpers-carousel-arrows.php';
	}

	private function css( array $attributes ): string {
		return sgs_carousel_arrows_header_css( $attributes, '.h' );
	}

	public function test_an_unset_alignment_prints_only_the_gap(): void {
		$this->assertSame( '', $this->css( array( 'arrowPlacement' => 'header' ) ) );
		$this->assertSame(
			'.h>.sgs-carousel-arrows,.h>.sgs-container__inner>.sgs-carousel-arrows{margin-bottom:28px;}',
			$this->css(
				array(
					'arrowPlacement'   => 'header',
					'arrowHeaderGap'   => '28px',
					'arrowHeaderAlign' => array(),
				)
			)
		);
	}

	public function test_the_row_is_reached_through_the_content_band(): void {
		// A block that wraps its parts in the container's content band prints the row inside `.sgs-container__inner`.
		$this->assertStringContainsString(
			'.h>.sgs-container__inner>.sgs-carousel-arrows',
			$this->css(
				array(
					'arrowPlacement' => 'header',
					'arrowHeaderGap' => '28px',
				)
			)
		);
	}

	public function test_the_space_between_the_arrows_prints_on_the_row(): void {
		$this->assertSame(
			'.h>.sgs-carousel-arrows,.h>.sgs-container__inner>.sgs-carousel-arrows{column-gap:10px;}',
			$this->css(
				array(
					'arrowPlacement'     => 'header',
					'arrowHeaderSpacing' => '10px',
				)
			)
		);
	}

	public function test_each_device_states_both_insets_and_the_translate(): void {
		$css = $this->css(
			array(
				'arrowPlacement'   => 'header',
				'arrowHeaderAlign' => array(
					'tablet' => 'start',
					'mobile' => 'center',
				),
			)
		);
		$this->assertStringContainsString( '@media', $css );
		$this->assertStringContainsString( 'inset-inline-start:0', $css );
		$this->assertStringContainsString( 'inset-inline-end:auto', $css );
		$this->assertStringContainsString( 'inset-inline-start:50%', $css );
		$this->assertStringContainsString( 'translate:-50% 0', $css );
		$this->assertStringStartsWith( '@media', $css, 'the desktop row keeps its stylesheet place' );
	}

	public function test_arrows_beside_the_track_take_no_row_rule(): void {
		$this->assertSame( '', $this->css( array( 'arrowHeaderAlign' => array( 'desktop' => 'start' ) ) ) );
	}

	public function test_a_value_outside_the_choices_prints_nothing(): void {
		$this->assertSame(
			'',
			$this->css(
				array(
					'arrowPlacement'   => 'header',
					'arrowHeaderAlign' => array( 'desktop' => 'left;color:red' ),
				)
			)
		);
	}
}
