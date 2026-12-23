<?php
/**
 * R116: sgs/order-items gives the order total row's value its own size, weight and family (totalValue*), painted on
 * `.sgs-order-items__total .sgs-order-items__value`, so a draft's small "Paid" value is not the row-wide size.
 *
 * Run: php vendor/bin/phpunit --filter FixR116Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FixR116Test extends TestCase {

	/** A guest order placed a minute ago: one variable-product line with options, one plain line, every totals row. */
	private static function order( array $over = array() ): array {
		return array_replace(
			array(
				'id'              => 726,
				'key'             => 'wc_order_abc',
				'created'         => time() - 60,
				'ship'            => 'Tracked <b>48</b>',
				'ship_total'      => 3.95,
				'shipping'        => array( array( 'name' => 'Tracked 48' ) ),
				'items'           => array(
					array(
						'name'  => 'Zookies <script>alert(1)</script>',
						'qty'   => 2,
						'price' => '<span class="amount">&pound;24.00</span>',
						'fmeta' => array(
							array( 'display_key' => 'Flavour', 'display_value' => '<p>Chocolate</p>' ),
							array( 'display_key' => 'Size', 'display_value' => 'Box of 6' ),
						),
					),
					array(
						'name'  => 'Plain cookie',
						'qty'   => 1,
						'price' => '<span class="amount">&pound;8.50</span>',
						'fmeta' => array(),
					),
				),
				'totals'          => array(
					'cart_subtotal' => array( 'value' => '<span class="amount">&pound;32.50</span>' ),
					'discount'      => array( 'value' => '-<span class="amount">&pound;2.00</span>' ),
					'order_total'   => array( 'value' => '<span class="amount">&pound;34.45</span>' ),
				),
			),
			$over
		);
	}

	private function render( array $attrs, array $scenario, array $options = array() ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$prepend = __DIR__ . '/stubs/order-stubs.php';
		$attrs_f = tempnam( sys_get_temp_dir(), 'sgsoi' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		putenv( 'SGS_T_SCENARIO=' . json_encode( $scenario, JSON_THROW_ON_ERROR ) );
		if ( array() !== $options ) {
			putenv( 'SGS_QA_OPTIONS=' . json_encode( $options, JSON_THROW_ON_ERROR ) );
		}
		try {
			$cmd = escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( $prepend )
				. ' ' . escapeshellarg( $harness ) . ' --slug sgs/order-items --attrs-file ' . escapeshellarg( $attrs_f ) . ' 2>&1';
			$out = (string) sgs_shell_exec( $cmd );
		} finally {
			putenv( 'SGS_T_SCENARIO' );
			putenv( 'SGS_QA_OPTIONS' );
			@unlink( $attrs_f );
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	private function scenario( array $order = array(), array $over = array() ): array {
		return array_replace(
			array(
				'orders' => array( self::order( $order ) ),
				'query'  => array( 'order-received' => '726' ),
				'key'    => 'wc_order_abc',
				'user'   => 0,
			),
			$over
		);
	}


	public function test_total_value_settings_paint_the_value_cell_only(): void {
		$html = $this->render(
			array(
				'totalFontSize'            => 26,
				'totalFontSizeUnit'        => 'px',
				'totalValueFontSize'       => 13,
				'totalValueFontSizeUnit'   => 'px',
				'totalValueFontWeight'     => '400',
			),
			$this->scenario()
		);
		preg_match_all( '/([^{}]*)\{([^}]*)\}/', $html, $rules, PREG_SET_ORDER );
		$hit  = false;
		$seen = array();
		foreach ( $rules as $r ) {
			if ( str_contains( $r[1], '__total' ) ) {
				$seen[] = trim( $r[0] );
			}
			if ( str_contains( $r[1], '__total' ) && str_contains( $r[1], '__value' ) && str_contains( $r[2], 'font-size:13px' ) ) {
				$hit = true;
			}
		}
		$this->assertTrue( $hit, 'no rule paints font-size:13px on ".sgs-order-items__total .sgs-order-items__value"; total rules printed: ' . implode( ' ', $seen ) );
	}

	/** The declarations of every rule whose selector is exactly $selector's tail (after the block's uid scope). */
	private function declarations_for( string $html, string $tail ): string {
		preg_match_all( '/([^{}]*)\{([^}]*)\}/', $html, $rules, PREG_SET_ORDER );
		$out = '';
		foreach ( $rules as $r ) {
			if ( str_ends_with( trim( $r[1] ), $tail ) ) {
				$out .= $r[2];
			}
		}
		return $out;
	}

	public function test_the_value_settings_reach_the_value_cell_with_weight_and_family_and_leave_the_row_alone(): void {
		$html = $this->render(
			array(
				'totalFontSize'          => 26,
				'totalFontSizeUnit'      => 'px',
				'totalValueFontSize'     => 13,
				'totalValueFontSizeUnit' => 'px',
				'totalValueFontWeight'   => '400',
				'totalValueFontFamily'   => 'Georgia, serif',
			),
			$this->scenario()
		);
		$value = $this->declarations_for( $html, '.sgs-order-items__total .sgs-order-items__value' );
		$this->assertStringContainsString( 'font-size:13px', $value );
		$this->assertStringContainsString( 'font-weight:400', $value );
		$this->assertStringContainsString( 'Georgia', $value );
		$row = $this->declarations_for( $html, '.sgs-order-items__total' );
		$this->assertStringContainsString( 'font-size:26px', $row, 'the row keeps its own size' );
		$this->assertStringNotContainsString( '13px', $row, 'the value setting never reaches the row' );
		$this->assertStringNotContainsString( 'font-weight:400', $row );
	}

	public function test_unset_value_settings_print_no_value_rule(): void {
		$html = $this->render( array( 'totalFontSize' => 26, 'totalFontSizeUnit' => 'px' ), $this->scenario() );
		$this->assertSame( '', $this->declarations_for( $html, '.sgs-order-items__total .sgs-order-items__value' ) );
	}

	/**
	 * The scope class hashes the attributes WordPress hands render.php, defaults included, so a default on a new attribute would
	 * re-hash every saved order-items block. The `totalValue*` attributes therefore declare none (an unset unit prints px).
	 */
	public function test_the_total_value_attributes_declare_no_default(): void {
		$json = json_decode( (string) file_get_contents( dirname( __DIR__, 2 ) . '/src/blocks/order-items/block.json' ), true );
		foreach ( array( 'totalValueFontFamily', 'totalValueFontSize', 'totalValueFontSizeUnit', 'totalValueFontWeight' ) as $name ) {
			$this->assertArrayHasKey( $name, $json['attributes'], $name . ' is declared' );
			$this->assertArrayNotHasKey( 'default', $json['attributes'][ $name ], $name . ' carries no default (a default re-hashes every saved block)' );
		}
	}

	public function test_a_value_size_with_no_unit_prints_px(): void {
		$html  = $this->render( array( 'totalValueFontSize' => 13 ), $this->scenario() );
		$value = $this->declarations_for( $html, '.sgs-order-items__total .sgs-order-items__value' );
		$this->assertStringContainsString( 'font-size:13px', $value, 'unit unset falls back to px: ' . $value );
	}
}
