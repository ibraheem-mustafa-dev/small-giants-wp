<?php
/**
 * The image fallback (`imageFallback`, `imageFallbackColour`) is one shared piece: sgs/card-grid and sgs/testimonial read both
 * settings and print the fill declaration through includes/helpers-image-fallback.php, and mount the editor controls from
 * src/components/ImageFallbackControls.js, with no copy of either.
 *
 * Run with: vendor/bin/phpunit --filter ImageFallbackSharedHelperTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ImageFallbackSharedHelperTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function source( string $relative ): string {
		return (string) file_get_contents( dirname( __DIR__, 2 ) . '/' . $relative );
	}

	public function test_both_blocks_read_and_print_the_fallback_through_the_shared_helper(): void {
		$sources = array(
			'testimonial' => $this->source( 'src/blocks/testimonial/render.php' ),
			'card-grid'   => $this->source( 'src/blocks/card-grid/render.php' ) . $this->source( 'src/blocks/card-grid/glyph-fallback.php' ),
		);
		foreach ( $sources as $block => $php ) {
			$this->assertStringContainsString( 'sgs_image_fallback_on(', $php, "$block asks the shared helper whether the fallback is on" );
			$this->assertStringContainsString( 'sgs_image_fallback_fill_decl(', $php, "$block prints the fill through the shared helper" );
			$this->assertStringNotContainsString( "attributes['imageFallback']", $php, "$block reads the switch only through the helper" );
			$this->assertStringNotContainsString( "attributes['imageFallbackColour']", $php, "$block reads the fill only through the helper" );
		}
	}

	public function test_both_blocks_mount_the_shared_editor_controls(): void {
		$testimonial = $this->source( 'src/blocks/testimonial/edit.js' );
		$card_grid   = $this->source( 'src/blocks/card-grid/components/GlyphOverlayPanels.js' )
			. $this->source( 'src/blocks/card-grid/components/ElementColourPanels.js' )
			. $this->source( 'src/blocks/card-grid/components/CardGridCanvas.js' );
		foreach ( array( 'testimonial' => $testimonial, 'card-grid' => $card_grid ) as $block => $js ) {
			$this->assertStringContainsString( '<ImageFallbackToggle', $js, "$block mounts the shared switch" );
			$this->assertStringContainsString( 'imageFallbackColourRow(', $js, "$block takes the shared fill row" );
			$this->assertStringContainsString( 'imageFallbackFill(', $js, "$block paints its canvas tile with the shared fill" );
			$this->assertStringNotContainsString( 'imageFallbackColour:', $js, "$block writes the fill through the shared row only" );
		}
	}

	public function test_the_same_fill_prints_on_both_blocks(): void {
		$card = $this->render_block( 'sgs/card-grid', array( 'items' => array( array( '_key' => 'a', 'title' => 'Alpha' ) ), 'imageFallback' => true, 'imageFallbackColour' => '#102030' ), array(), array(), '', true );
		$this->assertStringContainsString( '--sgs-card-grid-fallback-bg:#102030;', $card['css'], 'card-grid: the fill prints as its custom property' );
		$tm = $this->render_block( 'sgs/testimonial', array( 'quote' => 'Q.', 'reviewerName' => 'Ann', 'imageFallback' => true, 'imageFallbackColour' => '#102030' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-testimonial__avatar-fallback\{background-color:#102030;\}/', $tm['css'], 'testimonial: the same fill prints as the tile\'s background' );
		$none = $this->render_block( 'sgs/testimonial', array( 'quote' => 'Q.', 'reviewerName' => 'Ann', 'imageFallback' => true ) );
		$this->assertDoesNotMatchRegularExpression( '/avatar-fallback\{background-color/', $none['css'], 'no fill set: the stylesheet default governs' );
	}
}
