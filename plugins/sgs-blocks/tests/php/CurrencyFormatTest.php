<?php
/**
 * The shop's currency format, as seeded for prices written in the browser and as the gift card form writes it.
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\PreserveGlobalState;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use PHPUnit\Framework\TestCase;
use SGS\Blocks\Gift_Card\Gift_Card_Money;

#[RunTestsInSeparateProcesses]
#[PreserveGlobalState( false )]
final class CurrencyFormatTest extends TestCase {

	protected function setUp(): void {
		require __DIR__ . '/support/currency-format-shop.php';
	}

	public function test_browser_format_takes_the_shop_marks_and_symbol_side(): void {
		$this->assertSame(
			array(
				'currency_minor_unit'         => 2,
				'currency_decimal_separator'  => ',',
				'currency_thousand_separator' => '.',
				'currency_prefix'             => '',
				'currency_suffix'             => ' €',
			),
			sgs_currency_format()
		);
	}

	public function test_a_card_context_carries_an_unusual_format(): void {
		$this->assertSame( array( 'currency' => sgs_currency_format() ), sgs_currency_format_context() );
	}

	public function test_gift_card_amounts_carry_the_shop_marks(): void {
		$this->assertSame( '1.500,00 €', Gift_Card_Money::format_price( 150000 ) );
		$this->assertSame( '1.500 €', Gift_Card_Money::format_whole( 150000 ) );
		$this->assertSame( '-12,50 €', Gift_Card_Money::format_price( -1250 ) );
	}

	public function test_feed_decimals_stay_machine_readable(): void {
		$this->assertSame( '1500.00', Gift_Card_Money::decimal( 150000 ) );
	}
}
