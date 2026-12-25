<?php
/**
 * The product card's price-line gap setting: empty prints no rule, a CSS length prints the column gap on the price row
 * (the price group inherits it), and anything that is not a length prints nothing.
 *
 * Run with: vendor/bin/phpunit --filter ProductCardPriceRowGapTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

final class ProductCardPriceRowGapTest extends TestCase {

	use BlockHarnessRenderTrait;

	private function css( array $attrs ): string {
		return $this->render_block( 'sgs/product-card', $attrs )['css'];
	}

	public function test_empty_prints_no_column_gap(): void {
		$this->assertStringNotContainsString( 'column-gap', $this->css( array() ) );
	}

	public function test_a_length_prints_the_column_gap_on_the_price_row(): void {
		$this->assertMatchesRegularExpression( '/ \.price-row,\.[a-z0-9-]+ \.sgs-product-card__price-row\{column-gap:8px;\}/', $this->css( array( 'priceRowGap' => '8px' ) ) );
	}

	public function test_a_value_that_is_not_a_length_prints_nothing(): void {
		$this->assertStringNotContainsString( 'body{x', $this->css( array( 'priceRowGap' => '8px}body{x' ) ) );
	}
}
