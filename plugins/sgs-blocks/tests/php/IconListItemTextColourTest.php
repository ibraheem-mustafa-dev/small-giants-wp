<?php
/**
 * Icon list: an item's own `textColour` paints that item's words (its text span and its link) at rest, over the
 * block-level textColour, with no specificity above the hover rules; an item with none keeps the block's colour (FR-2-53).
 *
 * Run with: vendor/bin/phpunit --filter IconListItemTextColourTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListItemTextColourTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list( array $items, array $extra = array() ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'items'      => $items,
					'markerType' => 'none',
				),
				$extra
			)
		);
	}

	public function test_the_item_that_holds_a_colour_paints_its_text_and_its_link_and_no_other_item_does(): void {
		$out = $this->list(
			array(
				array(
					'text' => 'Contact',
					'url'  => 'https://example.test/contact/',
				),
				array(
					'text' => 'Phone',
					'url'  => 'tel:0121',
				),
				array(
					'text'       => 'WhatsApp me',
					'url'        => 'https://wa.me/1',
					'textColour' => '#1B7F43',
				),
			)
		);

		$sel = ':where(.sgs-icon-list__item:nth-child(3))';
		$this->assertStringContainsString( $sel . ' .sgs-icon-list__text,', $out['css'] );
		$this->assertStringContainsString( $sel . ' .sgs-icon-list__text .sgs-icon-list__item-link{color:#1B7F43;}', $out['css'] );
		$this->assertStringNotContainsString( ':nth-child(1))', $out['css'] );
		$this->assertStringNotContainsString( ':nth-child(2))', $out['css'] );
	}

	public function test_a_palette_slug_is_its_preset_variable(): void {
		$out = $this->list(
			array(
				array( 'text' => 'One' ),
				array(
					'text'       => 'Two',
					'textColour' => 'success',
				),
			)
		);

		$this->assertMatchesRegularExpression( '/:nth-child\(2\)\) \.sgs-icon-list__text\{color:var\(--wp--preset--color--success[^;]*;\}|:nth-child\(2\)\) \.sgs-icon-list__text,[^{]*\{color:var\(--wp--preset--color--success/', $out['css'] );
	}

	public function test_the_block_text_colour_still_paints_every_item_and_the_item_rule_adds_nothing_to_its_hover(): void {
		$out = $this->list(
			array(
				array( 'text' => 'One' ),
				array(
					'text'       => 'Two',
					'textColour' => '#1B7F43',
				),
			),
			array(
				'textColour'      => '#141414',
				'textColourHover' => '#000000',
			)
		);

		$this->assertStringContainsString( 'color:#141414', $out['css'] );
		$this->assertStringContainsString( ':hover', $out['css'] );
		$this->assertStringNotContainsString( ':nth-child(2)):hover', $out['css'], 'the item rule is a resting rule only' );
	}

	public function test_negative_control_no_item_colour_prints_no_item_rule(): void {
		foreach ( array(
			array( array( 'text' => 'One' ) ),
			array(
				array(
					'text'       => 'One',
					'textColour' => '',
				),
			),
		) as $items ) {
			$out = $this->list( $items );
			$this->assertStringNotContainsString( ':where(.sgs-icon-list__item:nth-child', $out['css'], json_encode( $items ) );
		}
	}
}
