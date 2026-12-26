<?php
/**
 * A saved pointed-at text colour covers the same area as the stylesheet default it replaces: the whole of a plain row, and
 * the link of a linked row. The colour saved for one single item follows the same rule.
 *
 * Run: php vendor/bin/phpunit --filter IconListPlainRowHoverTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListPlainRowHoverTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $items, array $extra = array() ): string {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array(
					'items'      => $items,
					'markerType' => 'emoji',
				),
				$extra
			)
		)['css'];
	}

	public function test_the_list_colour_is_keyed_on_the_whole_plain_row(): void {
		$css = $this->css( array( array( 'text' => 'Metal, Gold' ) ), array( 'textColourHover' => '#5e584f' ) );
		$this->assertMatchesRegularExpression( '/\.sgs-icon-list__item:not\(\.sgs-icon-list__item--linked\):hover \.sgs-icon-list__text\{color:#5e584f/', $css );
	}

	public function test_an_items_own_colour_is_keyed_on_its_row_only_when_the_row_has_no_link(): void {
		$css = $this->css(
			array(
				array(
					'text'            => 'Plain',
					'textColourHover' => '#111111',
				),
				array(
					'text'            => 'Linked',
					'url'             => 'https://example.org/',
					'textColourHover' => '#222222',
				),
			)
		);
		$this->assertMatchesRegularExpression( '/:nth-child\(1\):hover \.sgs-icon-list__text\{color:#111111/', $css );
		$this->assertDoesNotMatchRegularExpression( '/:nth-child\(2\):hover \.sgs-icon-list__text\{/', $css );
		$this->assertStringContainsString( '#222222', $css );
	}

	public function test_no_saved_colour_prints_no_row_rule(): void {
		$this->assertStringNotContainsString( '__item--linked):hover', $this->css( array( array( 'text' => 'Plain' ) ) ) );
	}
}
