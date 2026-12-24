<?php
/**
 * The sgs/button "Shrink to fit, smallest size" (textShrinkMin) setting: the rendered button carries the smallest size for the view
 * module (shared/text-fit), and nothing changes when the setting is off or holds no length.
 *
 * Run with: php vendor/phpunit/phpunit/phpunit --filter ButtonTextShrinkTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ButtonTextShrinkTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function html( array $attributes ): string {
		return $this->render_block( 'sgs/button', array_merge( array( 'label' => 'Become A Trade Customer' ), $attributes ) )['html'];
	}

	public function test_the_button_carries_its_smallest_size(): void {
		$out = $this->html( array( 'textShrinkMin' => '14px' ) );
		$this->assertMatchesRegularExpression( '/<(a|button|span|div)[^>]*\sdata-sgs-text-fit="14px"/', $out );
		$this->assertStringContainsString( 'sgs-button__label', $out );
		$this->assertDoesNotMatchRegularExpression( '/\sstyle="/', $out, 'no inline style declaration' );
	}

	public function test_any_length_unit_is_taken(): void {
		$this->assertStringContainsString( 'data-sgs-text-fit="0.875rem"', $this->html( array( 'textShrinkMin' => '0.875rem' ) ) );
	}

	public function test_off_by_default_and_when_empty(): void {
		$this->assertStringNotContainsString( 'data-sgs-text-fit', $this->html( array() ) );
		$this->assertStringNotContainsString( 'data-sgs-text-fit', $this->html( array( 'textShrinkMin' => '' ) ) );
	}

	public function test_a_value_that_is_no_length_is_refused(): void {
		$out = $this->html( array( 'textShrinkMin' => '14px;color:red' ) );
		$this->assertStringNotContainsString( 'data-sgs-text-fit', $out );
		$this->assertStringNotContainsString( 'color:red', $out );
	}

	public function test_the_stylesheet_keeps_one_line_and_reads_the_fitted_size(): void {
		$css = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/button/style.css' );
		$this->assertMatchesRegularExpression( '/\.sgs-button\.sgs-button\[data-sgs-text-fit\]\s*\{\s*white-space:\s*nowrap;/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-button__label\[data-sgs-fitted\]\s*\{\s*font-size:\s*var\(--sgs-btn-fit-size\);/', $css );
	}
}
