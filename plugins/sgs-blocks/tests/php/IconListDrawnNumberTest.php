<?php
/**
 * Icon list: a numbered list with a space or a mark after the number draws the number inside the item as a `::before`
 * counter (the browser's own number sits outside the item and takes neither). With neither set, the native marker stays.
 *
 * Run with: vendor/bin/phpunit --filter IconListDrawnNumberTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListDrawnNumberTest extends TestCase {

	use BlockHarnessRenderTrait;

	/**
	 * Render a two-item numbered list.
	 *
	 * @param array $extra Attributes over the base.
	 * @return array Harness output.
	 */
	private function numbered( array $extra ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'markerType' => 'numbered',
					'items'      => array( array( 'text' => 'Payment terms' ), array( 'text' => 'Delivery' ) ),
				),
				$extra
			)
		);
	}

	public function test_MUST_FAIL_a_space_draws_the_bare_number_inside_the_item(): void {
		$out = $this->numbered(
			array(
				'numberGap'    => array( 'desktop' => '10px' ),
				'numberFormat' => 'decimal-leading-zero',
			)
		);

		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__item::before\{color:[^}]*content:counter\(list-item,decimal-leading-zero\);\}/', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__item::before\{margin-inline-end:10px;?\}/', $out['css'] );
		$this->assertStringNotContainsString( '::marker', $out['css'] );
		$this->assertStringContainsString( 'sgs-icon-list--number-drawn', $out['html'] );
	}

	public function test_MUST_FAIL_the_space_is_set_per_device(): void {
		$out = $this->numbered( array( 'numberGap' => array( 'mobile' => '6px' ) ) );

		$this->assertMatchesRegularExpression( '/@media[^{]*max-width[^{]*\{[^}]*::before\{margin-inline-end:6px;?\}/', $out['css'] );
		$this->assertStringContainsString( 'sgs-icon-list--number-drawn', $out['html'] );
	}

	public function test_a_mark_follows_the_number_and_is_safe_in_css(): void {
		$out = $this->numbered( array( 'numberSuffix' => ')' ) );
		$this->assertStringContainsString( 'content:counter(list-item) ")"', $out['css'] );

		$out = $this->numbered( array( 'numberSuffix' => '"}<a' ) );
		$this->assertStringContainsString( 'content:counter(list-item) "\\"a"', $out['css'] );
	}

	public function test_negative_control_unset_keeps_the_native_marker(): void {
		$out = $this->numbered( array( 'numberColour' => 'primary' ) );

		$this->assertStringContainsString( '.sgs-icon-list__item::marker{', $out['css'] );
		$this->assertStringNotContainsString( 'counter(', $out['css'] );
		$this->assertStringNotContainsString( 'number-drawn', $out['html'] );
	}

	public function test_MUST_FAIL_a_drawn_leading_zero_number_leaves_the_browsers_own_off(): void {
		foreach ( array( array( 'numberGap' => array( 'desktop' => '10px' ) ), array( 'numberSuffix' => '.' ) ) as $drawn ) {
			$out = $this->numbered( $drawn + array( 'numberFormat' => 'decimal-leading-zero' ) );
			$this->assertStringNotContainsString( 'list-style-type', $out['css'] );
			$this->assertStringContainsString( 'content:counter(list-item,decimal-leading-zero)', $out['css'] );
		}
	}

	public function test_an_undrawn_leading_zero_number_keeps_the_browsers_own(): void {
		$out = $this->numbered( array( 'numberFormat' => 'decimal-leading-zero' ) );

		$this->assertStringContainsString( 'list-style-type:decimal-leading-zero;', $out['css'] );
		$this->assertStringNotContainsString( 'counter(', $out['css'] );
	}

	public function test_a_bullet_list_ignores_both(): void {
		$out = $this->numbered(
			array(
				'markerType'   => 'bullet',
				'numberGap'    => array( 'desktop' => '10px' ),
				'numberSuffix' => '.',
			)
		);

		$this->assertStringNotContainsString( 'counter(', $out['css'] );
		$this->assertStringNotContainsString( 'number-drawn', $out['html'] );
	}
}
