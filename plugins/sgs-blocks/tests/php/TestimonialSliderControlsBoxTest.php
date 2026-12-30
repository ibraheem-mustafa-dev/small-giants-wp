<?php
/**
 * The sgs/testimonial-slider controls box (dots and pause button) is printed only when it holds one of them.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter TestimonialSliderControlsBoxTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * The slider's controls box.
 */
final class TestimonialSliderControlsBoxTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * Render a two-slide slider.
	 *
	 * @param array<string, mixed> $attrs Attributes on top of the slides.
	 * @return string Rendered HTML.
	 */
	private function render_slider( array $attrs ): string {
		$inner = array(
			array( 'name' => 'sgs/testimonial', 'attributes' => array(), 'html' => '<div>One</div>' ),
			array( 'name' => 'sgs/testimonial', 'attributes' => array(), 'html' => '<div>Two</div>' ),
		);
		return $this->render_block( 'sgs/testimonial-slider', $attrs, array(), array(), '', false, array( 'inner-blocks-file' => $inner ) )['html'];
	}

	/**
	 * No dots and no pause button: no box.
	 */
	public function test_no_box_when_it_would_be_empty(): void {
		$html = $this->render_slider( array( 'showDots' => false ) );

		$this->assertStringContainsString( 'sgs-testimonial-slider', $html );
		$this->assertStringNotContainsString( 'sgs-testimonial-slider__controls', $html );
	}

	/**
	 * With dots the box is printed.
	 */
	public function test_box_holds_the_dots(): void {
		$html = $this->render_slider( array( 'showDots' => true ) );

		$this->assertStringContainsString( 'sgs-testimonial-slider__controls', $html );
		$this->assertStringContainsString( 'sgs-testimonial-slider__dot', $html );
	}
}
