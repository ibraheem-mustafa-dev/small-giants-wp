<?php
/**
 * R118: sgs/filter-search has its own input text settings (size, weight, family), through the shared typography
 * prefix `input` (inputFontSize, inputFontSizeUnit, inputFontWeight, inputFontFamily), unset by default so existing
 * sites render as today. The block's render needs WooCommerce taxonomies to print anything, so this reads the
 * declarations (block.json) and the render file's typography call.
 *
 * Run: php vendor/bin/phpunit --filter FixR118Test
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class FixR118Test extends TestCase {

	private const DIR = __DIR__ . '/../../src/blocks/filter-search/';

	public function test_the_input_typography_attributes_are_declared_and_empty_by_default(): void {
		$attrs = json_decode( (string) file_get_contents( self::DIR . 'block.json' ), true, 512, JSON_THROW_ON_ERROR )['attributes'];
		$missing = array_values( array_filter( array( 'inputFontSize', 'inputFontSizeUnit', 'inputFontWeight', 'inputFontFamily' ), static fn( $n ) => ! isset( $attrs[ $n ] ) ) );
		$this->assertSame( array(), $missing, 'sgs/filter-search block.json lacks the input text settings: ' . implode( ', ', $missing ) );
		foreach ( array( 'inputFontSize', 'inputFontWeight', 'inputFontFamily' ) as $n ) {
			$this->assertContains( $attrs[ $n ]['default'] ?? '', array( '', null, 0, array() ), "{$n} must default to empty so existing sites are unchanged" ); // The size is a per-device object (Spec 35), so its empty default is {}.
		}
	}

	public function test_the_render_paints_them_on_the_input(): void {
		$php = (string) file_get_contents( self::DIR . 'render.php' ) . (string) file_get_contents( self::DIR . 'resolve-taxonomy-terms.php' ) . (string) file_get_contents( self::DIR . 'resolve-chip-taxonomy.php' );
		$this->assertMatchesRegularExpression( "/sgs_typography_css_rule\(\s*\\\$attributes,\s*'input'/", $php, 'the filter-search render prints no sgs_typography_css_rule for the input prefix' );
	}

	private function render( array $attrs ): string {
		$harness = dirname( __DIR__, 2 ) . '/scripts/qa/lib/render-css-harness.php';
		$attrs_f = tempnam( sys_get_temp_dir(), 'sgsfs' );
		$tax_f   = tempnam( sys_get_temp_dir(), 'sgsft' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		file_put_contents(
			$tax_f,
			json_encode(
				array(
					'product_brand' => array(
						'label'        => 'Brand',
						'object_types' => array( 'product' ),
						'terms'        => array(
							array( 'term_id' => 1, 'slug' => 'acme', 'name' => 'Acme', 'count' => 3 ),
							array( 'term_id' => 2, 'slug' => 'zeta', 'name' => 'Zeta', 'count' => 5 ),
						),
					),
				),
				JSON_THROW_ON_ERROR
			)
		);
		try {
			$out = (string) sgs_shell_exec( escapeshellarg( PHP_BINARY ) . ' -d auto_prepend_file=' . escapeshellarg( __DIR__ . '/stubs/filter-search-stubs.php' ) . ' ' . escapeshellarg( $harness ) . ' --slug sgs/filter-search --attrs-file ' . escapeshellarg( $attrs_f ) . ' --taxonomies-file ' . escapeshellarg( $tax_f ) . ' 2>&1' );
		} finally {
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $tax_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertIsArray( $decoded, 'harness did not return JSON: ' . $out );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) ( $decoded['css'] ?? '' ) . (string) ( $decoded['html'] ?? '' );
	}

	public function test_the_input_text_settings_print_on_the_input_only(): void {
		$css = $this->render(
			array(
				'searchMode'        => 'taxonomy-terms',
				'taxonomy'          => 'product_brand',
				'threshold'         => 2,
				'inputFontSize'     => array( 'desktop' => 14, 'mobile' => 16 ),
				'inputFontSizeUnit' => 'px',
				'inputFontWeight'   => '500',
				'inputFontFamily'   => 'Georgia, serif',
			)
		);
		preg_match_all( '/([^{}@]+)\{([^}]*)\}/', $css, $m, PREG_SET_ORDER );
		$input = '';
		$other = '';
		foreach ( $m as $r ) {
			if ( str_contains( $r[2], 'font-size' ) || str_contains( $r[2], 'font-weight' ) || str_contains( $r[2], 'font-family' ) ) {
				if ( str_ends_with( trim( $r[1] ), '.sgs-filter-search__input' ) ) {
					$input .= $r[2];
				} elseif ( ! str_contains( $r[1] . $r[2], '.sgs-filter-search__input' ) ) {
					$other .= trim( $r[1] ) . '{' . $r[2] . '} ';
				}
			}
		}
		$this->assertStringContainsString( 'font-size:14px', $input, 'the desktop size prints on the input: ' . $css );
		$this->assertStringContainsString( 'font-weight:500', $input );
		$this->assertStringContainsString( 'Georgia', $input );
		$this->assertMatchesRegularExpression( '/@media[^{]*\{[^{}]*\.sgs-filter-search__input\{[^}]*font-size:16px/', $css, 'the mobile size prints in its own media query' );
		$this->assertSame( '', $other, 'no other element takes a font setting' );
	}

	public function test_unset_input_text_settings_print_nothing(): void {
		$css = $this->render( array( 'searchMode' => 'taxonomy-terms', 'taxonomy' => 'product_brand', 'threshold' => 2 ) );
		$this->assertStringContainsString( 'sgs-filter-search__input', $css, 'control: the input renders' );
		$this->assertDoesNotMatchRegularExpression( '/\.sgs-filter-search__input\{[^}]*font-(size|weight|family)/', $css );
	}

	/**
	 * The scope class hashes the attributes WordPress hands render.php, defaults included, so a default on a new attribute would
	 * re-hash every saved filter-search block. The input text attributes therefore declare none (an unset unit prints px).
	 */
	public function test_the_input_text_attributes_declare_no_default(): void {
		$attrs = json_decode( (string) file_get_contents( self::DIR . 'block.json' ), true, 512, JSON_THROW_ON_ERROR )['attributes'];
		foreach ( array( 'inputFontFamily', 'inputFontSize', 'inputFontSizeUnit', 'inputFontWeight' ) as $name ) {
			$this->assertArrayHasKey( $name, $attrs, $name . ' is declared' );
			$this->assertArrayNotHasKey( 'default', $attrs[ $name ], $name . ' carries no default (a default re-hashes every saved block)' );
		}
	}

	public function test_an_input_size_with_no_unit_prints_px(): void {
		$css = $this->render( array( 'searchMode' => 'taxonomy-terms', 'taxonomy' => 'product_brand', 'threshold' => 2, 'inputFontSize' => array( 'desktop' => 14 ) ) );
		$this->assertMatchesRegularExpression( '/\.sgs-filter-search__input\{[^}]*font-size:14px/', $css, 'unit unset falls back to px: ' . $css );
	}

	public function test_a_default_block_prints_no_empty_style_element(): void {
		$css = $this->render( array( 'searchMode' => 'taxonomy-terms', 'taxonomy' => 'product_brand', 'threshold' => 2 ) );
		$this->assertDoesNotMatchRegularExpression( '/<style[^>]*>\s*<\/style>/', $css, 'an empty <style></style> was printed' );
	}
}
