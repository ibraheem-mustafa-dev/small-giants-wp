<?php
/**
 * Tests: two layout facts of the theme's shop and checkout stylesheet.
 *
 * The plain filter panel's switch row is 52px with its 1px rule, which sits on the row's wrapper; and the words of a delivery
 * choice card stand in the middle of the card, since the two cards share a row's height.
 *
 * Run with:
 *   vendor/bin/phpunit --filter ThemeShopCardRowsTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class ThemeShopCardRowsTest extends TestCase {

	private function rule( string $selector ): string {
		$css = (string) file_get_contents( dirname( __DIR__, 4 ) . '/theme/sgs-theme/assets/css/woocommerce.css' );
		$this->assertSame( 1, preg_match( '/^' . preg_quote( $selector, '/' ) . ' \{([^}]*)\}/m', $css, $m ), "one rule for {$selector}" );
		return $m[1];
	}

	public function test_the_plain_switch_label_leaves_room_for_the_row_rule(): void {
		$this->assertStringContainsString( 'min-height: calc(52px - 1px);', $this->rule( '.sgs-shop-filters-plain .sgs-shop-filters__bool-filter-label' ) );
	}

	public function test_a_delivery_card_centres_its_words(): void {
		$card = $this->rule( '.wc-block-checkout__shipping-method-container .wc-block-checkout__shipping-method-option' );
		$this->assertStringContainsString( 'flex-direction: column;', $card );
		$this->assertStringContainsString( 'justify-content: center;', $card );
	}
}
