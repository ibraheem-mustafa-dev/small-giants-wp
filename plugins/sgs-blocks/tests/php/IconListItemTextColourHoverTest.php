<?php
/**
 * Icon list: an item's own `textColourHover` paints that item's words (its text span and its link) on hover and keyboard
 * focus, above the block-level textColourHover, on the same states that one answers; an item with none takes the block's.
 *
 * Run with: vendor/bin/phpunit --filter IconListItemTextColourHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListItemTextColourHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list_css( array $items, array $extra = array() ): string {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'items'           => $items,
					'markerType'      => 'none',
					'textColourHover' => '#7A4B12',
				),
				$extra
			)
		)['css'];
	}

	/** The rules naming item `$n` in a hover or focus state. */
	private function item_state_rules( string $css, int $n ): array {
		preg_match_all( '/[^{}]*:nth-child\(' . $n . '\)[^{}]*(?::hover|:focus)[^{}]*\{[^{}]*\}/', $css, $m );
		return $m[0];
	}

	public function test_an_item_keeps_its_own_colour_on_hover_and_focus_while_the_others_take_the_blocks(): void {
		$css = $this->list_css(
			array(
				array(
					'text' => 'Contact',
					'url'  => 'https://example.test/contact/',
				),
				array(
					'text'            => 'WhatsApp me',
					'url'             => 'https://wa.me/1',
					'textColour'      => '#1B7F43',
					'textColourHover' => '#1B7F43',
				),
			)
		);

		$rules = implode( "\n", $this->item_state_rules( $css, 2 ) );
		$this->assertStringContainsString( '.sgs-icon-list__item:nth-child(2) .sgs-icon-list__text:hover', $rules );
		$this->assertStringContainsString( '.sgs-icon-list__item:nth-child(2) .sgs-icon-list__text .sgs-icon-list__item-link:hover', $rules );
		$this->assertStringContainsString( '.sgs-icon-list__item:nth-child(2) .sgs-icon-list__text:focus-visible', $rules );
		$this->assertStringContainsString( '.sgs-icon-list__item:nth-child(2) .sgs-icon-list__text .sgs-icon-list__item-link:focus-visible', $rules );
		$this->assertStringContainsString( 'color:#1B7F43', $rules );
		$this->assertSame( array(), $this->item_state_rules( $css, 1 ), 'the item with no hover colour of its own takes the block\'s' );
		$this->assertStringContainsString( 'color:#7A4B12', $css );
	}

	public function test_a_list_that_shifts_its_text_keys_the_item_hover_on_the_row_as_the_blocks_is(): void {
		$css = $this->list_css(
			array(
				array( 'text' => 'One' ),
				array(
					'text'            => 'Two',
					'textColourHover' => 'success',
				),
			),
			array( 'itemTextShiftHover' => 6 )
		);

		$rules = implode( "\n", $this->item_state_rules( $css, 2 ) );
		$this->assertStringContainsString( '.sgs-icon-list__item:nth-child(2):hover .sgs-icon-list__text', $rules );
		$this->assertStringContainsString( '.sgs-icon-list__item:nth-child(2):has(:focus-visible) .sgs-icon-list__text', $rules );
		$this->assertStringContainsString( 'color:var(--wp--preset--color--success', $rules );
	}

	public function test_a_block_gradient_is_cleared_under_the_items_solid_hover_colour(): void {
		$css = $this->list_css(
			array(
				array(
					'text'            => 'One',
					'textColourHover' => '#000000',
				),
			),
			array( 'textColourHoverGradient' => 'linear-gradient(90deg,#111111,#222222)' )
		);

		$this->assertStringContainsString( 'color:#000000;background-image:none', implode( '', $this->item_state_rules( $css, 1 ) ) );
	}

	public function test_an_item_hover_colour_works_with_no_block_hover_colour(): void {
		$css = $this->list_css(
			array(
				array(
					'text'            => 'One',
					'textColourHover' => '#B00020',
				),
			),
			array( 'textColourHover' => '' )
		);

		$this->assertStringContainsString( 'color:#B00020', implode( '', $this->item_state_rules( $css, 1 ) ) );
	}

	public function test_negative_control_an_empty_item_hover_prints_no_item_state_rule(): void {
		$css = $this->list_css(
			array(
				array(
					'text'            => 'One',
					'textColour'      => '#1B7F43',
					'textColourHover' => '',
				),
			)
		);

		$this->assertSame( array(), $this->item_state_rules( $css, 1 ) );
	}
}
