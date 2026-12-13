<?php
/**
 * Where a carousel's arrows sit (arrowPlacement, arrowHeaderGap) is one shared piece: includes/helpers-carousel-arrows.php reads the
 * two settings and prints the row, its gap rule and the arrows left beside the track, and src/components/CarouselArrowPlacement.js
 * holds the two inspector items. sgs/testimonial-slider calls both and carries no copy; its output is pinned by
 * TestimonialSliderArrowPlacementTest.
 *
 * Run with: vendor/bin/phpunit --filter CarouselArrowPlacementSharedTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class CarouselArrowPlacementSharedTest extends TestCase {

	private function source( string $relative ): string {
		return (string) file_get_contents( dirname( __DIR__, 2 ) . '/' . $relative );
	}

	public function test_the_slider_prints_its_arrows_row_through_the_shared_helper(): void {
		$render = $this->source( 'src/blocks/testimonial-slider/render.php' );
		$this->assertStringContainsString( 'helpers-carousel-arrows.php', $render );
		$this->assertStringContainsString( 'sgs_carousel_arrows_row(', $render );
		$this->assertStringContainsString( 'sgs_carousel_arrows_header_css(', $render );
		$this->assertStringNotContainsString( "'arrowPlacement'", $render, 'the slider reads the placement only through the helper' );
		$this->assertStringNotContainsString( "'arrowHeaderGap'", $render, 'the slider reads the gap only through the helper' );
	}

	public function test_the_slider_mounts_the_shared_inspector_items(): void {
		$edit = $this->source( 'src/blocks/testimonial-slider/edit.js' );
		$this->assertStringContainsString( '<CarouselArrowPlacementItems', $edit );
		$this->assertStringNotContainsString( "'Gap above the track'", $edit, 'the slider carries no copy of the gap control' );
		$this->assertStringNotContainsString( "'In the header row'", $edit, 'the slider carries no copy of the placement choice' );
		$shared = $this->source( 'src/components/CarouselArrowPlacement.js' );
		$this->assertStringContainsString( 'export default function CarouselArrowPlacementItems', $shared );
	}

	public function test_the_helper_only_lifts_the_arrows_for_header_placement_with_arrows_drawn(): void {
		$helper = $this->source( 'includes/helpers-carousel-arrows.php' );
		$this->assertStringContainsString( "'header' === ( \$attributes['arrowPlacement'] ?? 'beside' )", $helper, 'any value but header keeps the arrows beside the track' );
		$this->assertStringContainsString( "'' !== \$prev_html", $helper, 'no arrows, no row' );
	}
}
