<?php
/**
 * A typed price read with the shop's decimal and thousand marks (`sgs_typed_price_to_pence()`), against the case
 * table the gift card form's script also runs (tests/js/gift-card-form-price.test.js).
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use SGS\Blocks\Gift_Card\Gift_Card_Amounts;
use SGS\Blocks\Gift_Card\Gift_Card_Money;

require_once __DIR__ . '/support/gift-card-domain.php';

final class TypedPriceTest extends TestCase {

	public static function cases(): array {
		$rows = json_decode( (string) file_get_contents( dirname( __DIR__ ) . '/fixtures/typed-price-cases.json' ), true );
		$out  = array();
		foreach ( $rows as $row ) {
			$out[ "{$row['shop'][0]} {$row['shop'][1]} [{$row['text']}]" ] = array( $row['text'], $row['shop'][0], $row['shop'][1], $row['pence'] );
		}
		return $out;
	}

	#[DataProvider( 'cases' )]
	public function test_typed_text_reads_as_pence( string $text, string $decimal, string $thousand, ?int $pence ): void {
		$this->assertSame( $pence, sgs_typed_price_to_pence( $text, $decimal, $thousand ) );
	}

	public function test_the_shop_symbol_is_ignored(): void {
		$this->assertSame( 1250, sgs_typed_price_to_pence( '12,50 €', ',', '.', '€' ) );
	}

	public function test_a_custom_gift_card_amount_with_a_decimal_comma(): void {
		$config = Gift_Card_Amounts::config( array( 1500 ), true, 1000, 500000 );
		$this->assertSame( 1250, Gift_Card_Amounts::resolve( $config, 'custom', '12,50' ) );
	}

	public function test_the_largest_amount_still_applies(): void {
		$this->assertNull( Gift_Card_Money::to_pence( '10,000.01' ) );
		$this->assertSame( Gift_Card_Money::MAX_PENCE, Gift_Card_Money::to_pence( '10,000' ) );
	}
}
