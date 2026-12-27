<?php
/**
 * Gift component: colours of the opened fields box, the switch text and the gift-only line's tick border.
 *
 * Run with: vendor/bin/phpunit --filter PartColourDGiftOrderTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class PartColourDGiftOrderTest extends TestCase {

	/**
	 * The CSS the block prints, with its own scope class taken out.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 */
	private function css( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = (string) tempnam( sys_get_temp_dir(), 'sgsgo' );
		file_put_contents( $file, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/gift-order-render-prepend.php' )
				. ' ' . escapeshellarg( $harness ) . ' --slug sgs/gift-order --attrs-file ' . escapeshellarg( $file ) . ' 2>&1'
			);
		} finally {
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) preg_replace( '/\.sgs-gift-order-[0-9a-f]{8}(?=\.sgs-gift-order)/', '', (string) $decoded['css'] );
	}

	public function test_colours_print_on_their_parts(): void {
		$css = $this->css(
			array(
				'giftFieldsBackground'        => '#110001',
				'giftFieldsBackgroundHover'   => '#110002',
				'giftFieldsBorderColour'      => '#110003',
				'giftFieldsBorderColourHover' => '#110004',
				'giftSwitchTextColour'        => '#110005',
				'giftSwitchTextColourHover'   => '#110006',
				'giftOnlyTickBorderColour'    => '#110007',
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-gift-order \.sgs-gift-order__fields\{[^}]*background-color:#110001/', $css );
		$this->assertMatchesRegularExpression( '/__fields:hover\{[^}]*#110002/', $css );
		$this->assertStringContainsString( '.sgs-gift-order__fields{border:1px solid #110003}', $css );
		$this->assertMatchesRegularExpression( '/__fields:hover\{border-color:#110004/', $css );
		$this->assertMatchesRegularExpression( '/\.sgs-gift-order \.sgs-gift-order__switch-text\{color:#110005/', $css );
		$this->assertMatchesRegularExpression( '/__switch:hover \.sgs-gift-order__switch-text[^{}]*\{color:#110006/', $css );
		$this->assertMatchesRegularExpression( '/__tick\{[^}]*border-color:#110007/', $css );
	}

	public function test_empty_settings_print_what_no_settings_print(): void {
		$empty = array_fill_keys(
			array( 'giftFieldsBackground', 'giftFieldsBackgroundHover', 'giftFieldsBorderColour', 'giftFieldsBorderColourHover', 'giftSwitchTextColour', 'giftSwitchTextColourHover', 'giftOnlyTickBorderColour' ),
			''
		);
		$base  = array( 'giftHelpColour' => '#222222' );
		$css   = $this->css( $base );
		$this->assertStringContainsString( '#222222', $css, 'the block printed CSS, so the comparison is not vacuous' );
		$this->assertSame( $css, $this->css( $base + $empty ) );
	}
}
