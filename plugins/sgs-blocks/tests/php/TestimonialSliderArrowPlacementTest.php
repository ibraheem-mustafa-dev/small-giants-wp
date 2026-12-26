<?php
/**
 * sgs/testimonial-slider arrow placement (arrowPlacement, arrowHeaderGap): the arrows sit beside the track (the default, the
 * markup a slider with no setting has always printed) or in a row above it, at the end of the section header's row.
 *
 * Run with: vendor/bin/phpunit --filter TestimonialSliderArrowPlacementTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class TestimonialSliderArrowPlacementTest extends TestCase {

	/**
	 * Render the slider with one testimonial inside it.
	 *
	 * @param array<string, mixed> $attrs Block attributes.
	 * @return string Rendered HTML.
	 */
	private function render_slider( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f = tempnam( sys_get_temp_dir(), 'sgsat' );
		$inner_f = tempnam( sys_get_temp_dir(), 'sgsin' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $inner_f, json_encode( array( array( 'name' => 'sgs/testimonial', 'attributes' => array(), 'html' => '<div>Quote</div>' ) ), JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness )
				. ' --slug ' . escapeshellarg( 'sgs/testimonial-slider' )
				. ' --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --inner-blocks-file ' . escapeshellarg( $inner_f ) . ' 2>&1'
			);
		} finally {
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $inner_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	public function test_unset_and_beside_print_the_same_markup(): void {
		$unset  = $this->render_slider( array( 'showArrows' => true ) );
		$beside = $this->render_slider( array( 'showArrows' => true, 'arrowPlacement' => 'beside' ) );

		$this->assertSame( 1, preg_match( '/<div class="sgs-testimonial-slider__stage"><button[^>]*arrow--prev/', $unset ), 'the arrows are the track\'s siblings inside the stage' );
		$this->assertStringNotContainsString( 'sgs-testimonial-slider__arrows', $unset );
		$same = static fn ( string $html ): string => (string) preg_replace( '/(sgs-testimonial-slider|sgs-container)-[0-9a-f]{8}/', '$1-UID', $html );
		$this->assertSame( $same( $unset ), $same( $beside ) );
	}

	public function test_header_puts_both_arrows_in_a_row_before_the_stage_and_none_beside_the_track(): void {
		$html = $this->render_slider( array( 'showArrows' => true, 'arrowPlacement' => 'header' ) );

		$this->assertSame( 1, preg_match( '/<div class="sgs-carousel-arrows sgs-testimonial-slider__arrows"><button[^>]*arrow--prev.*?<\/button><button[^>]*arrow--next.*?<\/button><\/div><div class="sgs-testimonial-slider__stage"><div class="sgs-testimonial-slider__track"/s', $html ), 'the arrows row comes before the stage, which holds the track alone: ' . $html );
		$this->assertSame( 1, substr_count( $html, 'arrow--prev"' ), 'one previous arrow' );
		$this->assertSame( 1, substr_count( $html, 'arrow--next"' ), 'one next arrow' );
	}

	public function test_header_with_arrows_off_prints_no_row(): void {
		$html = $this->render_slider( array( 'showArrows' => false, 'arrowPlacement' => 'header' ) );

		$this->assertStringNotContainsString( 'sgs-testimonial-slider__arrows', $html );
		$this->assertStringNotContainsString( 'arrow--prev', $html );
	}

	public function test_an_unknown_placement_keeps_the_arrows_beside_the_track(): void {
		$html = $this->render_slider( array( 'showArrows' => true, 'arrowPlacement' => 'nowhere' ) );

		$this->assertStringNotContainsString( 'sgs-testimonial-slider__arrows', $html );
		$this->assertSame( 1, preg_match( '/<div class="sgs-testimonial-slider__stage"><button[^>]*arrow--prev/', $html ) );
	}

	public function test_the_gap_prints_a_scoped_rule_on_the_row_only_in_header_placement(): void {
		$header = $this->render_slider( array( 'showArrows' => true, 'arrowPlacement' => 'header', 'arrowHeaderGap' => '38px' ) );
		$beside = $this->render_slider( array( 'showArrows' => true, 'arrowHeaderGap' => '38px' ) );

		$this->assertSame( 1, preg_match( '/\.sgs-testimonial-slider-[0-9a-f]{8}\.wp-block-sgs-testimonial-slider>\.sgs-carousel-arrows,\.sgs-testimonial-slider-[0-9a-f]{8}\.wp-block-sgs-testimonial-slider>\.sgs-container__inner>\.sgs-carousel-arrows\{margin-bottom:38px;?\}/', $header ), 'the row\'s gap above the track: ' . $header );
		$this->assertStringNotContainsString( '38px', $beside, 'a slider that keeps the arrows beside the track prints no gap rule' );
		$this->assertStringNotContainsString( 'style="', $header );
	}
}
