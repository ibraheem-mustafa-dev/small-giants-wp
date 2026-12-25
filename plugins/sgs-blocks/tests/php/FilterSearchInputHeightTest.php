<?php
/**
 * Tests: sgs/filter-search's input minimum height. A set height is printed per device on the input (below the
 * stylesheet's 44px too); unset prints nothing.
 *
 * Run with: vendor/bin/phpunit --filter FilterSearchInputHeightTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FilterSearchInputHeightTest extends TestCase {

	/** The block's CSS, rendered with a taxonomy of three terms. */
	private function css( array $attrs ): string {
		$root    = dirname( __DIR__, 2 );
		$wrapper = tempnam( sys_get_temp_dir(), 'sgsfw' );
		$attrs_f = tempnam( sys_get_temp_dir(), 'sgsat' );
		$ctx_f   = tempnam( sys_get_temp_dir(), 'sgsct' );
		$terms   = array(
			'product_brand' => array(
				'object_types' => array( 'product' ),
				'terms'        => array( array( 'term_id' => 1 ), array( 'term_id' => 2 ), array( 'term_id' => 3 ) ),
			),
		);
		file_put_contents( $wrapper, '<?php $GLOBALS["sgs_qa_taxonomies"] = ' . var_export( $terms, true ) . '; require ' . var_export( $root . '/src/blocks/filter-search/render.php', true ) . ';' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents( $ctx_f, '{}' );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $root . '/scripts/qa/lib/render-css-harness.php' ) . ' --slug sgs/filter-search --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --context-file ' . escapeshellarg( $ctx_f ) . ' --render-file ' . escapeshellarg( $wrapper ) . ' 2>&1'
			);
		} finally {
			@unlink( $wrapper ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $ctx_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['css'];
	}

	public function test_a_set_height_is_printed_per_device(): void {
		$css = $this->css(
			array(
				'taxonomy'       => 'product_brand',
				'threshold'      => 2,
				'inputMinHeight' => array(
					'desktop' => '40px',
					'mobile'  => 36,
				),
			)
		);
		$this->assertMatchesRegularExpression( '/\.sgs-filter-search__input\{--sgs-filter-search-min-height:40px;\}/', $css );
		$this->assertMatchesRegularExpression( '/@media[^{]+\{[^{}]*\.sgs-filter-search__input\{--sgs-filter-search-min-height:36px;\}/', $css );
	}

	public function test_unset_prints_no_height(): void {
		$this->assertStringNotContainsString(
			'--sgs-filter-search-min-height',
			$this->css(
				array(
					'taxonomy'  => 'product_brand',
					'threshold' => 2,
				)
			)
		);
	}
}
