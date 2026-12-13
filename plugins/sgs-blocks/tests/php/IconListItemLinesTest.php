<?php
/**
 * Icon list: the Separators setting's outer-lines choices `after-each` and `before-each` draw one line on every item's own
 * edge, flush inside it, and none in the gap, so a list of several columns keeps a line under each item (the default and `end`
 * draw the line above an item, which in a grid crosses the columns).
 *
 * Run with: vendor/bin/phpunit --filter IconListItemLinesTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListItemLinesTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list( array $separators ): array {
		return $this->render_block(
			'sgs/icon-list',
			array(
				'items'       => array( array( 'text' => 'Certifications' ), array( 'text' => 'Trade' ), array( 'text' => 'Brands' ) ),
				'listColumns' => array( 'desktop' => 2 ),
				'gap'         => array( 'desktop' => '4px 20px' ),
				'separators'  => $separators,
			)
		);
	}

	private function row( string $edges ): array {
		return array(
			'row'   => array(
				'style'  => 'solid',
				'width'  => array( 'desktop' => '1px' ),
				'colour' => '#FFFFFF14',
			),
			'edges' => $edges,
		);
	}

	public function test_after_each_draws_a_line_flush_under_every_item_and_none_in_the_gap(): void {
		$css = $this->list( $this->row( 'after-each' ) )['css'];

		$this->assertMatchesRegularExpression( '/> \.sgs-icon-list__item::after\{content:"";position:absolute;pointer-events:none;inset-inline:0;inset-block-end:0;border-block-end:var\(--sgs-sep-w-row\) solid #FFFFFF14;\}/', $css );
		$this->assertStringNotContainsString( ':not(:first-child)::before', $css, 'no line above the second item, which sits in the first row of a two-column list' );
		$this->assertStringNotContainsString( ':last-child::after', $css, 'the last item is not singled out' );
	}

	public function test_before_each_draws_a_line_flush_above_every_item_the_first_included(): void {
		$css = $this->list( $this->row( 'before-each' ) )['css'];

		$this->assertMatchesRegularExpression( '/> \.sgs-icon-list__item::before\{content:"";position:absolute;pointer-events:none;inset-inline:0;inset-block-start:0;border-block-start:var\(--sgs-sep-w-row\) solid #FFFFFF14;\}/', $css );
		$this->assertStringNotContainsString( ':not(:first-child)', $css );
	}

	public function test_negative_control_the_default_and_an_unknown_choice_still_draw_between_the_items_only(): void {
		foreach ( array( 'between', '', 'under-each' ) as $edges ) {
			$css = $this->list( $this->row( $edges ) )['css'];
			$this->assertStringContainsString( ':not(:first-child)::before{', $css, "edges '$edges'" );
			$this->assertStringNotContainsString( '__item::after{', $css, "edges '$edges'" );
		}
	}
}
