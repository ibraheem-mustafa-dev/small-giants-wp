<?php
/**
 * The testimonial slider's Endless loop switch (render.php): on, one dot per testimonial and no marker for view.js; off, data-loop="false"
 * and one dot per position the narrowest view can rest at (view.js hides those a wider view cannot, tests/js/testimonial-slider-loop.test.js).
 *
 * @package SGS\Blocks\Tests
 */

use PHPUnit\Framework\TestCase;

/**
 * Renders the slider with six testimonials through the render harness.
 */
final class TestimonialSliderLoopTest extends TestCase {

	/**
	 * The slider's HTML for these attributes.
	 *
	 * @param array<string, mixed> $attrs Attributes.
	 * @return string The slider's HTML.
	 */
	private function render( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f = (string) tempnam( sys_get_temp_dir(), 'sgsal' );
		$inner_f = (string) tempnam( sys_get_temp_dir(), 'sgsil' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents(
			$inner_f,
			json_encode(
				array_fill(
					0,
					6,
					array(
						'name'       => 'sgs/testimonial',
						'attributes' => array(),
						'html'       => '<div>Quote</div>',
					)
				),
				JSON_THROW_ON_ERROR
			)
		);
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/testimonial-slider --attrs-file ' . escapeshellarg( $attrs_f ) . ' --inner-blocks-file ' . escapeshellarg( $inner_f ) . ' 2>&1'
			);
		} finally {
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $inner_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . $out );
		return (string) $decoded['html'];
	}

	/**
	 * How many dots the HTML holds.
	 *
	 * @param string $html The slider's HTML.
	 */
	private static function dots( string $html ): int {
		return preg_match_all( '/class="sgs-testimonial-slider__dot[ "]/', $html );
	}

	public function test_a_looping_slider_is_unchanged(): void {
		$html = $this->render( array( 'slidesVisible' => array( 'desktop' => 3 ) ) );
		$this->assertSame( 6, self::dots( $html ) );
		$this->assertStringNotContainsString( 'data-loop', $html );
	}

	public function test_off_draws_one_dot_per_position_of_the_narrowest_view(): void {
		$one = $this->render(
			array(
				'loopCarousel'  => false,
				'slidesVisible' => array(
					'desktop' => 3,
					'tablet'  => 2,
				),
			)
		);
		$this->assertStringContainsString( 'data-loop="false"', $one );
		$this->assertSame( 6, self::dots( $one ), 'mobile shows one unless set' );
		$two = $this->render(
			array(
				'loopCarousel'  => false,
				'slidesVisible' => array(
					'desktop' => 3,
					'mobile'  => 2,
				),
			)
		);
		$this->assertSame( 5, self::dots( $two ) );
	}

	/**
	 * The media conditions at which the track is told not to clip.
	 *
	 * @param string $html The slider's HTML.
	 * @return string[] One media condition per rule.
	 */
	private static function unclipped( string $html ): array {
		preg_match_all( '/@media([^{]+)\{[^{}]*__track\{overflow:visible\}\}/', $html, $m );
		return array_map( 'trim', $m[1] );
	}

	public function test_a_row_whose_slides_all_fit_and_do_not_loop_does_not_clip_them(): void {
		$three = self::unclipped(
			$this->render(
				array(
					'loopCarousel'  => false,
					'slidesVisible' => array( 'desktop' => 6 ),
				)
			)
		);
		$this->assertCount( 2, $three, 'desktop and the tablet that inherits it; a phone shows one of six' );
		$this->assertStringContainsString( 'min-width', $three[0] );
		$this->assertCount(
			1,
			self::unclipped(
				$this->render(
					array(
						'loopCarousel'  => false,
						'slidesVisible' => array(
							'desktop' => 6,
							'tablet'  => 2,
						),
					)
				)
			)
		);
		$this->assertSame(
			array(),
			self::unclipped(
				$this->render(
					array(
						'loopCarousel'  => false,
						'slidesVisible' => array( 'desktop' => 3 ),
					)
				)
			),
			'slides outside the window stay hidden'
		);
		$this->assertSame(
			array(),
			self::unclipped( $this->render( array( 'slidesVisible' => array( 'desktop' => 6 ) ) ) ),
			'a looping row holds copies outside the window'
		);
	}
}
