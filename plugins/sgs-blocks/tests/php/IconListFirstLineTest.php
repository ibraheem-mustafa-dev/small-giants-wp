<?php
/**
 * An icon list set "With the first line": every marker sits level with the first line of its item's text and the item sits
 * at the top of its row beside a taller neighbour. An icon with no circle behind it gets a box one text line tall.
 *
 * Run: php vendor/bin/phpunit --filter IconListFirstLineTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListFirstLineTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function items( array $extra = array() ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'items'          => array( array( 'text' => 'Free delivery' ), array( 'text' => 'Genuine and boxed' ) ),
					'markerType'     => 'emoji',
					'itemFontSize'   => 14,
					'itemLineHeight' => 1.5,
				),
				$extra
			)
		);
	}

	public function test_an_unboxed_icon_box_takes_the_words_size_and_line(): void {
		$out = $this->items( array( 'markerAlign' => 'first-line' ) );
		$this->assertStringContainsString( 'sgs-icon-list--first-line', $out['html'] );
		$this->assertStringContainsString( 'sgs-icon-list--line-icons', $out['html'] );
		$this->assertMatchesRegularExpression( '/__icon::before\{[^}]*font-size:14px/', $out['css'] );
		$this->assertMatchesRegularExpression( '/__icon::before\{[^}]*line-height:1\.5/', $out['css'] );
	}

	public function test_an_icon_in_a_circle_keeps_its_own_box(): void {
		$out = $this->items(
			array(
				'markerAlign'          => 'first-line',
				'iconBackgroundColour' => 'primary',
			)
		);
		$this->assertStringContainsString( 'sgs-icon-list--first-line', $out['html'] );
		$this->assertStringNotContainsString( 'sgs-icon-list--line-icons', $out['html'] );
		$this->assertStringNotContainsString( '__icon::before', $out['css'] );
	}

	public function test_other_values_print_nothing_new(): void {
		foreach ( array( array(), array( 'markerAlign' => 'center' ) ) as $case ) {
			$out = $this->items( $case );
			$this->assertStringNotContainsString( 'first-line', $out['html'] );
			$this->assertStringNotContainsString( 'line-icons', $out['html'] );
			$this->assertStringNotContainsString( '__icon::before', $out['css'] );
		}
	}

	public function test_the_stylesheet_aligns_the_item_to_the_top(): void {
		$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/icon-list/style.css' );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list--first-line \.sgs-icon-list__item \{[^}]*align-items: flex-start;/', $sheet );
	}
}
