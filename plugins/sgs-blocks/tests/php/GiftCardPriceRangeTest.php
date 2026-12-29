<?php
/**
 * A gift card's highest price for WooCommerce's price filter.
 *
 * Run with: vendor/bin/phpunit --filter GiftCardPriceRangeTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\Group;
use SGS\Blocks\Gift_Card\Gift_Card_Amounts;
use SGS\Blocks\Gift_Card\Gift_Card_Price_Range;
use SGS\Blocks\Tests\Support\Gift_Card_Test_Case;

require_once __DIR__ . '/support/Gift_Card_Test_Case.php';
require_once dirname( __DIR__, 2 ) . '/includes/gift-card/class-gift-card-product-type.php';
require_once dirname( __DIR__, 2 ) . '/includes/gift-card/class-gift-card-price-range.php';

#[Group( 'sgs_gift_card' )]
final class GiftCardPriceRangeTest extends Gift_Card_Test_Case {

	/**
	 * The price rows a card with these settings holds.
	 *
	 * @param int[]  $fixed  Fixed amounts, in pence.
	 * @param bool   $custom Whether the buyer may choose an amount.
	 * @param int    $max    Highest chosen amount, in pence.
	 * @param string $price  The card's price.
	 * @return array<int,string>
	 */
	private function rows( array $fixed, bool $custom, int $max, string $price ): array {
		return Gift_Card_Price_Range::price_rows( $price, Gift_Card_Price_Range::highest( Gift_Card_Amounts::config( $fixed, $custom, 1000, $max ) ) );
	}

	public function test_fixed_amounts_only_reach_the_highest_of_them(): void {
		$this->assertSame( array( '15.00', '40.00' ), $this->rows( array( 1500, 2500, 4000 ), false, 10000, '15.00' ) );
	}

	public function test_custom_amounts_reach_the_custom_maximum(): void {
		$this->assertSame( array( '15.00', '100.00' ), $this->rows( array( 1500, 2500, 4000 ), true, 10000, '15.00' ) );
		$this->assertSame( array( '10.00', '100.00' ), $this->rows( array(), true, 10000, '10.00' ) );
	}

	public function test_a_custom_maximum_below_the_highest_fixed_amount_changes_nothing(): void {
		$this->assertSame( array( '15.00', '40.00' ), $this->rows( array( 1500, 2500, 4000 ), true, 3000, '15.00' ) );
	}

	public function test_a_card_of_one_amount_holds_its_price_alone(): void {
		$this->assertSame( array( '25.00' ), $this->rows( array( 2500 ), false, 0, '25.00' ) );
	}

	public function test_any_other_product_is_left_alone(): void {
		$variable = new class() {
			/**
			 * The product type.
			 *
			 * @return string
			 */
			public function get_type() {
				return 'variable';
			}
		};
		// No post functions exist here: reading or writing any price would be a fatal error.
		$this->assertFalse( function_exists( 'SGS\Blocks\Gift_Card\get_post_meta' ) );
		Gift_Card_Price_Range::sync( 257, $variable );
		$this->addToAssertionCount( 1 );
	}

	public function test_only_the_high_to_low_order_is_touched(): void {
		$clauses = array( 'orderby' => 'wc_product_meta_lookup.min_price ASC, wc_product_meta_lookup.product_id ASC' );
		$this->assertSame( $clauses, Gift_Card_Price_Range::keep_price_sort( $clauses ) );
	}
}
