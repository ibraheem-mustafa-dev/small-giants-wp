<?php
/**
 * sgs/icon-list: one item's own background circle colour (`items[].iconBackgroundColour`), printed over the list's circle.
 * A list whose items set none prints what it printed before.
 *
 * Run with: vendor/bin/phpunit --filter IconListItemCircleColourTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class IconListItemCircleColourTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $items, array $extra = array() ): string {
		return $this->render_block( 'sgs/icon-list', array_merge( array( 'items' => $items ), $extra ) )['css'];
	}

	public function test_an_empty_item_colour_prints_what_an_unset_one_prints(): void {
		$block = array( 'iconBackgroundColour' => '#f5efe6' );
		$plain = $this->css( array( array( 'text' => 'A' ) ), $block );
		$empty = $this->css( array( array( 'text' => 'A', 'iconBackgroundColour' => '' ) ), $block );
		$clean = static fn( string $css ): string => (string) preg_replace( '/sgs-[a-z-]*[0-9a-f]{8}/', 'UID', $css );
		$this->assertSame( $clean( $plain ), $clean( $empty ) );
		$this->assertStringNotContainsString( ':nth-child(1) .sgs-icon-list__icon{background-color', $plain );
	}

	public function test_an_item_colour_recolours_only_that_item_over_the_list_circle(): void {
		$css = $this->css(
			array( array( 'text' => 'A' ), array( 'text' => 'B', 'iconBackgroundColour' => '#fff0b3' ) ),
			array( 'iconBackgroundColour' => '#f5efe6' )
		);
		$this->assertStringContainsString( ':nth-child(2) .sgs-icon-list__icon{background-color:#fff0b3;}', $css );
		$this->assertStringNotContainsString( ':nth-child(1) .sgs-icon-list__icon{background-color', $css );
	}

	public function test_with_no_list_circle_the_item_colour_draws_the_circle_at_the_box_size(): void {
		$css = $this->css( array( array( 'text' => 'A', 'iconBackgroundColour' => '#fff0b3' ) ) );
		$this->assertStringContainsString( '.sgs-icon-list__icon{background-color:#fff0b3;border-radius:50%;width:26px;height:26px;}', $css );
		$sized = $this->css( array( array( 'text' => 'A', 'iconBackgroundColour' => '#fff0b3' ) ), array( 'iconBoxSize' => '34px' ) );
		$this->assertStringContainsString( 'border-radius:50%;width:34px;height:34px;}', $sized );
	}
}
