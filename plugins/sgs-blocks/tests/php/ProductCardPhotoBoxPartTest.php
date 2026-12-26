<?php
/**
 * sgs/product-card: every card's photo box carries the one part name `.sgs-product-card__media-wrap`, whichever render path
 * draws it, so a rule written for the photo (its ground, its grade) reaches a card with options as it does a simple one.
 *
 * Run with: vendor/bin/phpunit --filter ProductCardPhotoBoxPartTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

// PHPUnit test, not shipped code.
// phpcs:disable

use PHPUnit\Framework\TestCase;

final class ProductCardPhotoBoxPartTest extends TestCase {

	/** @return array<string,array{0:string}> */
	public static function card_paths(): array {
		return array(
			'simple product'                     => array( 'live-wc-simple' ),
			'product with no photo'              => array( 'live-wc-no-photo' ),
			'variable product, read-only card'   => array( 'readonly-variable' ),
			'ranged variable, configurator card' => array( 'interactive-variable' ),
		);
	}

	/** @dataProvider card_paths */
	#[\PHPUnit\Framework\Attributes\DataProvider( 'card_paths' )]
	public function test_the_photo_box_carries_the_shared_part_name( string $name ): void {
		$all  = json_decode( (string) file_get_contents( __DIR__ . '/../fixtures/motion/render-paths.json' ), true, 512, JSON_THROW_ON_ERROR );
		$card = $all['blocks']['product-card'];
		$path = $card['paths'][ $name ];
		$cmd  = escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php' ) . ' --slug sgs/product-card';
		$tmp  = array();
		$files = array( 'attrs-file' => array_merge( $card['base'] ?? array(), $path['attrs'] ) );
		foreach ( array( 'product' => 'product-file', 'manifest' => 'manifest-file' ) as $key => $flag ) {
			if ( isset( $path[ $key ] ) ) {
				$files[ $flag ] = $path[ $key ];
			}
		}
		foreach ( $files as $flag => $value ) {
			$f = tempnam( sys_get_temp_dir(), 'sgspb' );
			file_put_contents( $f, json_encode( $value, JSON_THROW_ON_ERROR ) );
			$tmp[] = $f;
			$cmd  .= ' --' . $flag . ' ' . escapeshellarg( $f );
		}
		$out = (string) sgs_shell_exec( $cmd . ' 2>&1' );
		foreach ( $tmp as $f ) {
			@unlink( $f );
		}
		$decoded = json_decode( substr( $out, (int) strpos( $out, '{"ok"' ) ), true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . substr( $out, 0, 400 ) );
		preg_match_all( '/<div[^>]*class="([^"]*(?<![\w-])(?:product-card__media|sgs-product-card__media-wrap)(?![\w-])[^"]*)"/', (string) $decoded['html'], $boxes );
		$this->assertNotEmpty( $boxes[1], 'positive control: the card drew a photo box' );
		foreach ( $boxes[1] as $classes ) {
			$this->assertContains( 'sgs-product-card__media-wrap', preg_split( '/\s+/', trim( $classes ) ), $name );
		}
	}
}
