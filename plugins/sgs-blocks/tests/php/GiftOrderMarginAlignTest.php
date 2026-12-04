<?php
/**
 * Outside spacing and tick box alignment of sgs/gift-order: `margin` prints one scoped rule on the block root through the
 * shared box emitter, `giftSwitchAlign` prints `align-items` on the tick box row, and a block that sets neither prints
 * neither.
 *
 * Every case renders the real render.php in a child process (scripts/qa/lib/render-css-harness.php), with the classes
 * the render needs defined by tests/php/stubs/gift-order-render-prepend.php.
 * Run with: php vendor/phpunit/phpunit/phpunit --filter GiftOrderMarginAlignTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class GiftOrderMarginAlignTest extends TestCase {

	/**
	 * Render the block and return the harness result.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 * @return array{html:string,css:string}
	 */
	private function render( array $attrs ): array {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = (string) tempnam( sys_get_temp_dir(), 'sgsgo' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) shell_exec(
				escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/gift-order-render-prepend.php' )
				. ' ' . escapeshellarg( $harness ) . ' --slug sgs/gift-order --attrs-file ' . escapeshellarg( $file ) . ' 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return array(
			'html' => (string) $decoded['html'],
			'css'  => (string) $decoded['css'],
		);
	}

	/** The block's own wrapper placeholder must print, or every assertion below proves nothing. */
	public function test_block_renders_its_placeholder(): void {
		$out = $this->render( array() );
		$this->assertStringContainsString( 'data-block-name="sgs/gift-order"', $out['html'] );
	}

	/** Negative control: neither setting set prints no style block at all. */
	public function test_unset_prints_no_margin_and_no_alignment_rule(): void {
		$out = $this->render( array() );
		$this->assertSame( '', $out['css'] );
		$this->assertStringNotContainsString( '<style', $out['html'] );
	}

	/** Negative control: the settings at their block.json defaults render exactly what an untouched block renders. */
	public function test_defaults_render_the_same_as_unset(): void {
		$unset    = $this->render( array() );
		$defaults = $this->render(
			array(
				'margin'          => array( 'desktop' => array() ),
				'giftSwitchAlign' => '',
			)
		);
		$this->assertSame( $unset, $defaults );
	}

	/** MUST FAIL on a render without the setting: the root had no margin rule. */
	public function test_per_side_margin_prints_one_scoped_rule_on_the_root(): void {
		$out = $this->render(
			array(
				'margin' => array(
					'desktop' => array(
						'top'    => '18px',
						'bottom' => '0',
					),
				),
			)
		);
		$this->assertSame( 1, preg_match_all( '/\.sgs-gift-order\{[^}]*\}/', $out['css'] ), 'one rule on the root: ' . $out['css'] );
		$this->assertStringContainsString( '.sgs-gift-order{margin-top:18px;margin-bottom:0px;}', $out['css'], 'only the set sides print, so an untouched side keeps the stylesheet value' );
		$this->assertStringNotContainsString( 'margin-left', $out['css'] );
		$this->assertStringNotContainsString( 'margin-right', $out['css'] );
		$this->assertStringNotContainsString( 'align-items', $out['css'] );
		$this->assertStringNotContainsString( 'style="', $out['html'] );
	}

	/** The tablet and mobile tiers print inside their own media queries on the same selector. */
	public function test_margin_tiers_print_inside_media_queries(): void {
		$out = $this->render(
			array(
				'margin' => array(
					'desktop' => array( 'top' => '18px' ),
					'mobile'  => array( 'top' => '8px' ),
				),
			)
		);
		$this->assertMatchesRegularExpression( '/@media[^{]*\{\.sgs-gift-order\{margin-top:8px;/', $out['css'] );
	}

	/** MUST FAIL on a render without the setting: the tick row had no alignment rule. */
	public function test_each_alignment_value_prints_align_items_on_the_tick_row(): void {
		foreach ( array( 'start', 'center', 'end' ) as $value ) {
			$out = $this->render( array( 'giftSwitchAlign' => $value ) );
			$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__switch{align-items:' . $value . ';}', $out['css'], $value );
			$this->assertSame(
				'start' === $value ? 0 : 1,
				substr_count( $out['css'], '.sgs-gift-order__checkbox{margin-top:0;}' ),
				$value . ': the top nudge on the box is dropped for every alignment but the top'
			);
			$this->assertStringNotContainsString( '.sgs-gift-order{margin', $out['css'], 'the alignment prints no outside spacing on the block' );
			$this->assertStringNotContainsString( 'style="', $out['html'] );
		}
	}

	/** An invalid value prints nothing. */
	public function test_invalid_alignment_prints_nothing(): void {
		foreach ( array( 'top', 'middle', 'flex-end', 'center;color:red', '<script>' ) as $value ) {
			$out = $this->render( array( 'giftSwitchAlign' => $value ) );
			$this->assertSame( '', $out['css'], $value );
		}
	}

	/** Both set: both rules print, the alignment on the tick row only. */
	public function test_both_settings_print_together(): void {
		$out = $this->render(
			array(
				'margin'          => array( 'desktop' => array( 'top' => '18px' ) ),
				'giftSwitchAlign' => 'center',
			)
		);
		$this->assertStringContainsString( '.sgs-gift-order{margin-top:18px;}', $out['css'] );
		$this->assertStringContainsString( '.sgs-gift-order .sgs-gift-order__switch{align-items:center;}', $out['css'] );
		$this->assertSame( 1, substr_count( $out['css'], 'align-items' ) );
	}
}
