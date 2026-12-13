<?php
/**
 * Icon list: `itemPaddingInline` paints the left and right padding inside each item row as `padding-inline` in a rule
 * scoped to the list (0,3,0), so it wins over a container's preset padding on the items (the mega panel's `columns` preset
 * prints 11px 12px in a :where() rule). Unset prints nothing, and a list that sets none keeps the preset.
 *
 * Run with: vendor/bin/phpunit --filter IconListItemPaddingInlineTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListItemPaddingInlineTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function list( array $extra ): array {
		return $this->render_block(
			'sgs/icon-list',
			array_merge(
				array( 'items' => array( array( 'text' => 'Ray-Ban' ), array( 'text' => 'Gucci' ) ) ),
				$extra
			)
		);
	}

	public function test_MUST_FAIL_the_setting_paints_padding_inline_on_the_item_row(): void {
		$out = $this->list( array( 'itemPaddingInline' => '0' ) );

		$this->assertMatchesRegularExpression(
			'/\.sgs-ilist-[0-9a-f]+\.wp-block-sgs-icon-list \.sgs-icon-list__item\{padding-inline:0(px)?;\}/',
			$out['css']
		);
	}

	public function test_a_length_is_kept_and_padding_block_is_a_separate_rule(): void {
		$out = $this->list( array( 'itemPaddingInline' => '6px', 'itemPaddingBlock' => '5px' ) );

		$this->assertStringContainsString( '.sgs-icon-list__item{padding-inline:6px;}', $out['css'] );
		$this->assertStringContainsString( '.sgs-icon-list__item{padding-block:5px;}', $out['css'] );
	}

	public function test_negative_control_unset_or_unsafe_prints_nothing(): void {
		foreach ( array( array(), array( 'itemPaddingInline' => '' ), array( 'itemPaddingInline' => 'url(x)' ) ) as $extra ) {
			$out = $this->list( $extra );
			$this->assertStringNotContainsString( 'padding-inline', $out['css'], json_encode( $extra ) );
		}
	}
}
