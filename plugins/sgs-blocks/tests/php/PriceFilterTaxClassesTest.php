<?php
/**
 * The price filter answers on a shop whose Standard tax class is read back as null (WooCommerce below 11.3.0).
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class PriceFilterTaxClassesTest extends TestCase {

	private function run_shop( string $woocommerce ): array {
		$output = array();
		$code   = 0;
		exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/support/price-filter-tax-classes-harness.php' ) . ' ' . escapeshellarg( $woocommerce ) . ' 2>&1', $output, $code );
		$this->assertSame( 0, $code, implode( "\n", $output ) );
		return (array) json_decode( implode( '', $output ), true );
	}

	public function test_a_price_filter_reads_every_tax_class_as_a_string(): void {
		$shop = $this->run_shop( '11.2.1' );
		$this->assertSame( array( '', 'parent' ), $shop['a price filter']['primed'] );
		$this->assertFalse( $shop['a price filter']['fails'] );
		$this->assertSame( array( 'where' => 'x' ), $shop['a price filter']['clauses'] );
		$this->assertSame( array( '', 'parent' ), $shop['a stale cached list']['primed'] );
	}

	public function test_a_query_without_a_price_is_left_alone(): void {
		$shop = $this->run_shop( '11.2.1' );
		$this->assertFalse( $shop['no price in the query']['primed'] );
		$this->assertTrue( $shop['no price in the query']['fails'], 'The stand-in must fail when nothing fills the list.' );
	}

	public function test_a_woocommerce_with_its_own_cast_is_left_alone(): void {
		$shop = $this->run_shop( '11.3.0' );
		$this->assertFalse( $shop['a price filter']['primed'] );
	}
}
