<?php
/**
 * Choice flow: it takes a product's picture only when it is a real photo, by the product card's test: a placeholder is left
 * out of the summary's picture and of the variation seed (so no option tile lays it over its swatch), and the brand fills the
 * photo's place instead. A real photo is used as before.
 *
 * Run: php vendor/bin/phpunit --filter ChoiceFlowPlaceholderPhotoTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/BlockHarnessRenderTrait.php';

/**
 * A placeholder is not a photo.
 */
final class ChoiceFlowPlaceholderPhotoTest extends TestCase {

	/**
	 * Render the summary panel and the variation seed for a product with the given photo.
	 *
	 * @param string $photo Photo case the runner stubs.
	 * @return array{panel: string, seed: string}
	 */
	private static function flow( string $photo ): array {
		$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( __DIR__ . '/stubs/choice-flow-photo-runner.php' ) . ' ' . escapeshellarg( $photo ) . ' 2>&1' );
		$got = json_decode( $out, true );
		self::assertIsArray( $got, $out );
		return $got;
	}

	public function test_a_real_photo_is_used_as_before(): void {
		$got = self::flow( 'aviator-600x600.jpg' );
		$this->assertStringContainsString( 'data-fallback-image="https://example.test/uploads/aviator-600x600.jpg"', $got['panel'] );
		$this->assertStringContainsString( 'class="sgs-choice-flow__summary-no-photo" aria-hidden="true" hidden', $got['panel'] );
		$this->assertStringContainsString( 'aviator-600x600.jpg', html_entity_decode( $got['seed'] ) );
	}

	public function test_a_placeholder_is_not_a_photo(): void {
		$got = self::flow( 'photo-to-come-600x600.avif' );
		$this->assertStringContainsString( 'data-fallback-image=""', $got['panel'] );
		$this->assertStringContainsString( 'class="sgs-choice-flow__summary-no-photo" aria-hidden="true">Acme</span>', $got['panel'] );
		$this->assertStringNotContainsString( 'photo-to-come', $got['panel'] );
		$this->assertStringContainsString( 'data-flow-combos=', $got['seed'] );
		$this->assertStringNotContainsString( 'photo-to-come', $got['seed'] );
	}

	public function test_a_product_with_no_image_shows_its_brand(): void {
		$got = self::flow( '' );
		$this->assertStringContainsString( 'class="sgs-choice-flow__summary-no-photo" aria-hidden="true">Acme</span>', $got['panel'] );
	}
}
