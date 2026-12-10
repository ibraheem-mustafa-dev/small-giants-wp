<?php
/**
 * sgs/icon-list: a row line height that is set reaches the words. The text span carries its own default line height
 * (style.css, zero specificity), so the row's value never reached them and every row came out taller than the value says.
 * The span now inherits the row's value; textElLineHeight, when set, replaces it; with neither set the default stays.
 *
 * Run with: vendor/bin/phpunit --filter IconListRowLineHeightTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListRowLineHeightTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list( array $extra ): array {
		return $this->render_block( 'sgs/icon-list', array_merge( array( 'items' => array( array( 'text' => 'Opticians', 'url' => 'https://example.test/opticians/' ) ) ), $extra ) );
	}

	public function test_a_set_row_line_height_is_inherited_by_the_text_span(): void {
		$out = $this->list( array( 'itemLineHeight' => 1.176 ) );

		$this->assertStringContainsString( '.sgs-icon-list__item{line-height:1.176;}', $out['css'] );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__text\{line-height:inherit;\}/', $out['css'] );
	}

	public function test_a_per_device_row_line_height_is_inherited_too(): void {
		$out = $this->list( array( 'itemLineHeight' => array( 'desktop' => 1.2, 'mobile' => 1.4 ) ) );

		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__text\{line-height:inherit;\}/', $out['css'] );
	}

	public function test_no_row_line_height_leaves_the_text_default(): void {
		$out = $this->list( array() );

		$this->assertStringNotContainsString( '.sgs-icon-list__text{line-height:inherit;}', $out['css'] );
	}

	public function test_an_empty_per_device_row_line_height_leaves_the_text_default(): void {
		$out = $this->list( array( 'itemLineHeight' => array( 'desktop' => '' ) ) );

		$this->assertStringNotContainsString( '.sgs-icon-list__text{line-height:inherit;}', $out['css'] );
	}

	public function test_the_text_line_height_replaces_the_inherited_one(): void {
		$out = $this->list( array( 'itemLineHeight' => 1.2, 'textElLineHeight' => array( 'desktop' => 1.6 ) ) );

		$this->assertStringNotContainsString( '.sgs-icon-list__text{line-height:inherit;}', $out['css'] );
		$this->assertStringContainsString( '.sgs-icon-list__text{line-height:1.6;}', $out['css'] );
	}
}
