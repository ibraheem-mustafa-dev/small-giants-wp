<?php
/**
 * An icon list drawn with a round dot marker keeps its dot level with the first text line and keeps its row divider
 * visible. The dot is the item's ::before, so the divider moves to the item's ::after (on ::before it was the top
 * border of the 8px circle, where a 1px line is invisible). Each item is a two-column row: the dot's block margins make it
 * one text line tall, so it centres on the first line; its end margin puts the text at the marker offset; and the list has
 * no start padding, so the divider runs from under the dot. The item text is a block so a row is the padding plus its own
 * lines, as the draft's block-level text is (Indus, IN-115, IN-116, IN-156, IN-190, IN-199).
 *
 * Run: php vendor/bin/phpunit --filter IconListDotLevelDividerTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListDotLevelDividerTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** The lists' real settings: Indus's dotted lists (the clone's saved icon-list: bullet, 8px dot, 13px padding, 1px divider before each item). */
	private function indus_list( array $extra = array() ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'items'            => array( array( 'text' => 'Quality assured' ), array( 'text' => 'Fast delivery' ), array( 'text' => 'Halal certified' ) ),
					'markerType'       => 'bullet',
					'markerSize'       => '8px',
					'iconColour'       => 'brand-blue',
					'itemPaddingBlock' => '13px',
					'separators'       => array(
						'row'   => array(
							'style'  => 'solid',
							'width'  => array( 'desktop' => '1px' ),
							'colour' => '#0A7EA847',
						),
						'edges' => 'before-each',
					),
				),
				$extra
			)
		);
	}

	/** The one rule of `$css` that starts with $selector_tail (a `> .sgs-icon-list__item::before` style tail), or ''. */
	private function rule( string $css, string $selector_tail ): string {
		return 1 === preg_match( '/[^{}]*' . preg_quote( $selector_tail, '/' ) . '\{[^}]*\}/', $css, $m ) ? $m[0] : '';
	}

	public function test_the_divider_is_the_1px_line_on_the_items_after_and_the_dot_keeps_before(): void {
		$out = $this->indus_list();
		$this->assertStringContainsString( 'sgs-icon-list--marker-dot', $out['html'] );
		$after = $this->rule( $out['css'], '> .sgs-icon-list__item::after' );
		$this->assertMatchesRegularExpression( '/border-block-start:var\(--sgs-sep-w-row\) solid #0A7EA847/', $after, 'the draft\'s divider: its colour, solid, on the item\'s ::after' );
		$this->assertStringContainsString( '--sgs-sep-w-row:1px', $out['css'], 'at the draft\'s 1px' );
		$before = $this->rule( $out['css'], '> .sgs-icon-list__item::before' );
		$this->assertStringNotContainsString( 'border-block-start', $before, 'the dot\'s pseudo carries no divider' );
		$this->assertStringContainsString( 'width:8px', $before, 'the dot stays on ::before' );
	}

	public function test_the_dot_is_one_line_tall_and_the_text_starts_at_the_offset(): void {
		$css = $this->indus_list( array( 'markerOffset' => '20px' ) )['css'];
		$dot = $this->rule( $css, '> .sgs-icon-list__item::before' );
		$this->assertStringContainsString( 'margin-block:calc((1lh - 8px) / 2)', $dot );
		$this->assertStringContainsString( 'margin-inline-end:max(0px, calc(20px - 8px))', $dot );
		$this->assertStringNotContainsString( 'inset-inline-start', $dot, 'the dot sits in the row, not in a padding beside it' );
		$this->assertStringContainsString( 'margin-inline-end:max(0px, calc(1.25em - 8px))', $this->indus_list()['css'], 'no offset saved: 1.25em' );
		$this->assertStringContainsString( 'margin-inline-end:max(0px, calc(0px - 8px))', $this->indus_list( array( 'markerOffset' => '0' ) )['css'], 'a bare 0 carries its unit, or the browser drops the rule' );
	}

	public function test_the_list_sits_flush_with_its_own_edge(): void {
		$this->assertStringNotContainsString( 'padding-inline-start', $this->indus_list()['css'] );
		$sheet = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/icon-list/style.css' );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list--marker-dot \{[^}]*padding-inline-start: 0;/', $sheet );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list--marker-dot > \.sgs-icon-list__item \{[^}]*display: grid;[^}]*align-content: center;/', $sheet );
	}

	public function test_an_item_gap_never_moves_the_text_off_the_offset(): void {
		$css  = $this->indus_list( array( 'itemGap' => array( 'desktop' => '30px' ) ) )['css'];
		$zero = strrpos( $css, '{gap:0;}' );
		$gap  = strrpos( $css, '{gap:30px;}' );
		$this->assertNotFalse( $zero );
		$this->assertTrue( false === $gap || $zero > $gap, 'the dot row\'s own gap comes last' );
	}

	public function test_the_dot_list_text_is_a_block_so_the_row_is_the_padding_plus_its_lines(): void {
		$out = $this->indus_list();
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__text\{display:block;\}/', $out['css'] );
	}

	public function test_a_divider_after_each_item_and_one_between_items_also_sit_on_after(): void {
		$trailing = $this->indus_list( array( 'separators' => array( 'row' => array( 'style' => 'solid', 'width' => array( 'desktop' => '1px' ), 'colour' => '#DDDDDD' ), 'edges' => 'after-each' ) ) );
		$this->assertMatchesRegularExpression( '/> \.sgs-icon-list__item::after\{[^}]*border-block-end:/', $trailing['css'] );
		$between = $this->indus_list( array( 'separators' => array( 'row' => array( 'style' => 'solid', 'width' => array( 'desktop' => '1px' ), 'colour' => '#DDDDDD' ) ) ) );
		$this->assertMatchesRegularExpression( '/> \.sgs-icon-list__item:not\(:first-child\)::after\{[^}]*border-block-start:/', $between['css'], 'the line between items is on ::after too' );
		$this->assertStringNotContainsString( ':not(:first-child)::before', $between['css'] );
	}

	public function test_the_hover_shift_still_wins_the_text_display(): void {
		$out = $this->indus_list( array( 'itemTextShiftHover' => 8 ) );
		$block = strpos( $out['css'], '.sgs-icon-list__text{display:block;}' );
		$shift = strpos( $out['css'], '.sgs-icon-list__text{display:inline-block;transition:transform' );
		$this->assertNotFalse( $block );
		$this->assertNotFalse( $shift );
		$this->assertGreaterThan( $block, $shift, 'the shift\'s inline-block comes after the block rule, so a transform still applies' );
	}

	public function test_a_list_with_no_dot_keeps_its_divider_on_before_and_its_text_inline(): void {
		// Other clients (Mama's and Eye Care save markerType none, emoji or icon and no markerSize): nothing of theirs changes.
		foreach ( array( 'none', 'emoji', 'bullet', 'icon', 'numbered' ) as $marker ) {
			$out = $this->render_block(
				'sgs/icon-list',
				array(
					'items'            => array( array( 'text' => 'One' ), array( 'text' => 'Two' ) ),
					'markerType'       => $marker,
					'itemPaddingBlock' => '13px',
					'separators'       => array( 'row' => array( 'style' => 'solid', 'width' => array( 'desktop' => '1px' ), 'colour' => '#DDDDDD' ), 'edges' => 'before-each' ),
				)
			);
			$this->assertStringNotContainsString( 'sgs-icon-list--marker-dot', $out['html'], $marker );
			$this->assertMatchesRegularExpression( '/> \.sgs-icon-list__item::before\{[^}]*border-block-start/', $out['css'], "{$marker}: divider stays on ::before" );
			$this->assertStringNotContainsString( 'margin-inline-end:max(', $out['css'], $marker );
			$this->assertDoesNotMatchRegularExpression( '/\.sgs-icon-list__text\{display:block;\}/', $out['css'], $marker );
		}
	}
}
