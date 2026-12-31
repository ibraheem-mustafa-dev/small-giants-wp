<?php
/**
 * A gift card's own form asks who it is for and takes the message, so sgs/gift-order prints nothing in the body of a gift card
 * product page; on any other product page it prints its switch.
 *
 * Renders the real render.php through scripts/qa/lib/render-css-harness.php.
 * Run with: php vendor/phpunit/phpunit/phpunit --filter GiftOrderGiftCardPageTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class GiftOrderGiftCardPageTest extends TestCase {

	private function render( string $type ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$file    = (string) tempnam( sys_get_temp_dir(), 'sgsgc' );
		file_put_contents( $file, '{}' );
		putenv( 'SGS_PAGE_PRODUCT_TYPE=' . $type );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/gift-card-page-prepend.php' )
				. ' ' . escapeshellarg( $harness ) . ' --slug sgs/gift-order --attrs-file ' . escapeshellarg( $file ) . ' 2>&1'
			);
		} finally {
			putenv( 'SGS_PAGE_PRODUCT_TYPE' );
			@unlink( $file ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['html'];
	}

	public function test_a_gift_cards_page_offers_no_gift_switch(): void {
		$this->assertSame( '', trim( $this->render( 'sgs_gift_card' ) ) );
	}

	public function test_any_other_product_page_keeps_the_switch(): void {
		foreach ( array( 'simple', 'variable', 'grouped' ) as $type ) {
			$this->assertStringContainsString( 'sgs-gift-order--product', $this->render( $type ), $type );
		}
	}
}
