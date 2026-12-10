<?php
/**
 * Mega panel: the preset's padding on the icon-list items inside it (`columns` 11px 12px, `cards` 0, `minimal` 15px 14px)
 * prints in a :where() rule of no specificity of its own, so the icon-list's own item padding setting (itemPaddingBlock,
 * a scoped rule of 0,3,0) wins by specificity, not by print order, and an icon-list that sets none still takes the
 * preset. The rule that sets the item's layout and corner keeps its selector.
 *
 * Run with: vendor/bin/phpunit --filter MegaPanelItemPaddingYieldsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class MegaPanelItemPaddingYieldsTest extends TestCase {

	use BlockHarnessRenderTrait;

	/** @return array<string, array{0:string,1:string}> */
	public static function presets(): array {
		return array(
			'columns' => array( 'columns', '11px 12px' ),
			'cards'   => array( 'cards', '0' ),
			'minimal' => array( 'minimal', '15px 14px' ),
		);
	}

	/**
	 * @dataProvider presets
	 */
	public function test_MUST_FAIL_the_preset_item_padding_is_a_where_rule_not_a_scoped_one( string $style, string $padding ): void {
		$out = $this->render_block( 'sgs/mega-panel', array( 'style' => $style ) );
		$css = $out['css'];

		$this->assertMatchesRegularExpression(
			'/:where\([^{}]*data-mega-style="' . $style . '"\][^{}]* \.sgs-mega-group\) \.sgs-icon-list__item\{padding:' . preg_quote( $padding, '/' ) . ';\}/',
			$css,
			'the preset padding prints at specificity 0,1,0'
		);
		$this->assertDoesNotMatchRegularExpression(
			'/(?<!:where\()\[data-mega-style="' . $style . '"\] \.sgs-mega-group \.sgs-icon-list__item\{[^}]*padding:/',
			$css,
			'no scoped rule carries the item padding any more'
		);
	}

	/**
	 * @dataProvider presets
	 */
	public function test_negative_control_the_items_layout_and_corner_keep_the_scoped_rule( string $style, string $padding ): void {
		$css = $this->render_block( 'sgs/mega-panel', array( 'style' => $style ) )['css'];

		$this->assertMatchesRegularExpression(
			'/\[data-mega-style="' . $style . '"\] \.sgs-mega-group \.sgs-icon-list__item\{display:flex;[^}]*border-radius:/',
			$css
		);
	}
}
