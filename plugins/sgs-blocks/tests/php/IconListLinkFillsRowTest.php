<?php
/**
 * sgs/icon-list: a linked row is one link in every marker mode. The link covers the row's marker, padding and words, and the
 * icon's own hover, press and focus rules also answer the row's; the row keeps its box.
 *
 * Run with: vendor/bin/phpunit --filter IconListLinkFillsRowTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListLinkFillsRowTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list( array $extra, bool $linked = true ): array {
		$item = $linked
			? array( 'text' => 'Opticians', 'url' => 'https://example.test/opticians/' )
			: array( 'text' => 'Opticians' );
		return $this->render_block( 'sgs/icon-list', array_merge( array( 'items' => array( $item ) ), $extra ) );
	}

	public function test_the_link_covers_the_whole_row_in_every_marker_mode(): void {
		foreach ( array( 'icon', 'emoji', 'bullet', 'numbered', 'none' ) as $mode ) {
			$out = $this->list( array( 'itemPaddingBlock' => '12px', 'markerType' => $mode ) );
			$this->assertStringContainsString( 'class="sgs-icon-list__item sgs-icon-list__item--linked"', $out['html'], $mode );
			$this->assertStringContainsString( '.sgs-icon-list__item{padding-block:12px;}', $out['css'], $mode . ': the row keeps its own padding, so its box never changes' );
			$this->assertStringNotContainsString( 'align-content:center', $out['css'], $mode . ': no layout of its own for a linked row' );
		}
		$style = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/icon-list/style.css' );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__item--linked\s*\{\s*position:\s*relative;/', $style );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__item--linked \.sgs-icon-list__item-link::after\s*\{[^}]*inset:\s*0;/', $style );
	}

	public function test_the_icons_own_hover_and_focus_rules_answer_the_linked_row(): void {
		$css = $this->list(
			array(
				'markerType'      => 'icon',
				'iconColour'      => '#ffffff',
				'iconColourHover' => '#d8ca50',
			)
		)['css'];

		$this->assertStringContainsString( '.sgs-icon-list__icon:is(:hover,:where(.sgs-icon-list__item--linked:hover) *)', $css );
		$this->assertStringContainsString( ':is(:focus-visible,:where(.sgs-icon-list__item--linked:has(:focus-visible)) *)', $css );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-icon-list__icon:hover[\s,{>]/', $css, 'no icon rule is left answering the icon alone' );
	}

	public function test_a_linked_rows_text_slides_by_margin_so_the_covering_link_stays_on_the_row(): void {
		$css = $this->list( array( 'itemTextShiftHover' => 6 ) )['css'];

		$this->assertMatchesRegularExpression( '/sgs-icon-list__item--linked[^{]*:hover[^{]*\{transform:none;margin-left:6px;margin-right:-6px;\}/', $css );
	}

	public function test_a_moved_links_words_take_the_movement_so_the_link_keeps_the_row(): void {
		$moves = array( 'sgsMotion' => array( 'v' => 1, 'elements' => array( 'item-link' => array( 'hover' => array( 'state' => array( 'values' => array( 'translateX' => 4 ) ) ) ) ) ) );
		$this->assertStringContainsString( '<span class="sgs-icon-list__link-words">Opticians</span></a>', $this->list( $moves )['html'] );
		$this->assertStringNotContainsString( 'sgs-icon-list__link-words', $this->list( $moves, false )['html'] );
		$this->assertStringContainsString( '>Opticians</a>', $this->list( array() )['html'], 'a link with no motion is drawn as before' );

		$style = (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/icon-list/style.css' );
		$moved = '\.sgs-icon-list__item--linked \.sgs-icon-list__item-link\[data-sgs-mc~="translate"\]';
		$this->assertMatchesRegularExpression( '/' . $moved . '\s*\{\s*translate:\s*none;/', $style );
		$this->assertMatchesRegularExpression( '/' . $moved . ' > \.sgs-icon-list__link-words\s*\{[^}]*--sgs-mh-tx:\s*inherit;[^}]*translate:\s*calc\(/', $style );
	}

	public function test_an_unlinked_row_has_no_linked_class(): void {
		$out = $this->list( array( 'itemPaddingBlock' => '12px' ), false );

		$this->assertStringNotContainsString( 'sgs-icon-list__item--linked"', $out['html'] );
		$this->assertStringContainsString( 'class="sgs-icon-list__item"', $out['html'] );
	}
}
