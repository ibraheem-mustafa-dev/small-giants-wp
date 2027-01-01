<?php
/**
 * Tests: sgs/buybox's quantity control (showQuantity, Spec 27): printed only where the setting is on and WooCommerce's own
 * control would show, with the limits the server's clamp uses (includes/helpers-quantity-limits.php).
 *
 * Renders the real render.php through tests/fixtures/buybox/flow-render-wrapper.php.
 *
 * Run with: vendor/bin/phpunit --filter BuyboxQuantityTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class BuyboxQuantityTest extends TestCase {

	private const DIR = __DIR__ . '/../fixtures/buybox';

	private static function render( array $attrs, array $product = array() ): string {
		$fixture            = json_decode( (string) file_get_contents( self::DIR . '/standard.json' ), true, 512, JSON_THROW_ON_ERROR );
		$fixture['attrs']   = array_merge( $fixture['attrs'], $attrs );
		$fixture['product'] = array_merge( $fixture['product'], array( 'type' => 'simple' ), $product );
		$cmd                = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( self::DIR . '/flow-render-wrapper.php' ) . ' --slug sgs/buybox --motion-targets';
		$files              = array();
		foreach ( array( 'attrs', 'product', 'manifest', 'context' ) as $key ) {
			$files[ $key ] = tempnam( sys_get_temp_dir(), 'sgsq' );
			file_put_contents( $files[ $key ], json_encode( $fixture[ $key ], JSON_THROW_ON_ERROR ) );
			$cmd .= ' --' . $key . '-file ' . escapeshellarg( $files[ $key ] );
		}
		try {
			$out = (string) sgs_shell_exec( $cmd . ' 2>&1' );
		} finally {
			array_map( 'unlink', $files );
		}
		$start   = strpos( $out, '{"ok"' );
		$decoded = false === $start ? null : json_decode( substr( $out, $start ), true );
		if ( ! is_array( $decoded ) || ! ( $decoded['ok'] ?? false ) ) {
			throw new RuntimeException( 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		}
		return (string) $decoded['html'];
	}

	private static function limits( array $product, array $filtered = array() ): array {
		$cmd = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( self::DIR . '/quantity-limits.php' ) . ' ' . self::arg( $product ) . ' ' . self::arg( (object) $filtered );
		return (array) json_decode( (string) sgs_shell_exec( $cmd ), true );
	}

	/** JSON as one shell argument: the quotes are escaped by hand because escapeshellarg() drops them on Windows. */
	private static function arg( $value ): string {
		$json = (string) json_encode( $value );
		return '\\' === DIRECTORY_SEPARATOR ? '"' . str_replace( '"', '\\"', $json ) . '"' : escapeshellarg( $json );
	}

	private static function input( string $html ): string {
		return 1 === preg_match( '#<input type="number" class="sgs-buybox__quantity-number"[^>]*>#', $html, $m ) ? $m[0] : '';
	}

	public function test_off_prints_nothing_and_an_unsaved_setting_is_off(): void {
		$unsaved = self::render( array() );
		$this->assertStringNotContainsString( 'sgs-buybox__quantity', $unsaved );
		$this->assertStringNotContainsString( 'cart-form--with-quantity', $unsaved );
		$this->assertStringNotContainsString( 'qtyLimits', $unsaved );
		$this->assertSame( $unsaved, self::render( array( 'showQuantity' => false ) ) );
	}

	public function test_on_prints_a_typeable_number_named_for_the_product(): void {
		$html = self::render( array( 'showQuantity' => true ) );
		$this->assertStringContainsString( 'buybox__cart-form--with-quantity', $html );
		$this->assertStringContainsString( 'value="1" min="1" step="1"', self::input( $html ), 'MUST FAIL: no max where nothing limits it' );
		$this->assertStringContainsString( 'aria-label="Test box quantity"', self::input( $html ) );
		$this->assertStringContainsString( 'aria-label="Reduce quantity of Test box"', $html );
		$this->assertStringContainsString( 'aria-label="Increase quantity of Test box"', $html );
		$this->assertStringContainsString( 'role="status"', $html );
	}

	public function test_stock_limits_the_most_to_the_servers_share(): void {
		$this->assertStringContainsString( 'max="6"', self::input( self::render( array( 'showQuantity' => true ), array( 'stock_quantity' => 20 ) ) ) );
	}

	public function test_no_control_where_there_is_no_choice_of_number(): void {
		foreach ( array( array( 'sold_individually' => true ), array( 'stock_quantity' => 1 ), array( 'stock_quantity' => 6 ) ) as $product ) {
			$this->assertSame( '', self::input( self::render( array( 'showQuantity' => true ), $product ) ), (string) json_encode( $product ) );
		}
	}

	public function test_limits_respect_the_filter_and_the_stock_share(): void {
		$product = array( 'id' => 1, 'name' => 'Box' );
		$this->assertSame( array( 'min' => 1, 'max' => 0, 'step' => 1 ), self::limits( $product )['limits'] );
		$this->assertSame( array( 'min' => 2, 'max' => 8, 'step' => 2 ), self::limits( $product, array( 'min_value' => 2, 'max_value' => 9, 'step' => 2 ) )['limits'] );
		$this->assertSame( array( 'min' => 1, 'max' => 3, 'step' => 1 ), self::limits( $product + array( 'stock_quantity' => 10 ), array( 'max_value' => 50 ) )['limits'] );
		$this->assertSame( 1, self::limits( $product + array( 'sold_individually' => true ) )['limits']['max'] );
		$this->assertFalse( self::limits( $product + array( 'purchasable' => false ) )['offered'] );
	}
}
