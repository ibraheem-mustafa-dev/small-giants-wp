<?php
/**
 * Filter search: colours of the search box fill and the term list's tick box, tick mark and count.
 *
 * Run with: vendor/bin/phpunit --filter PartColourDFilterSearchTest
 *
 * @package SGS\Blocks\Tests
 */

declare( strict_types=1 );

use PHPUnit\Framework\TestCase;

final class PartColourDFilterSearchTest extends TestCase {

	private const BASE = array(
		'taxonomy'   => 'product_brand',
		'threshold'  => 2,
		'textColour' => '#222222',
	);

	private const SETTINGS = array(
		'inputBackgroundColour',
		'inputBackgroundColourHover',
		'termCheckBackgroundColour',
		'termCheckBackgroundColourHover',
		'termCheckBackgroundColourCurrent',
		'termCheckBorderColour',
		'termCheckBorderColourHover',
		'termCheckBorderColourCurrent',
		'termCheckMarkColour',
		'termCheckMarkColourHover',
		'termCountColour',
		'termCountColourHover',
	);

	/**
	 * The CSS the block prints for a shop with three brands.
	 *
	 * @param array<string,mixed> $attrs Block attributes.
	 */
	private function css( array $attrs ): string {
		$root    = dirname( __DIR__, 2 );
		$wrapper = (string) tempnam( sys_get_temp_dir(), 'sgsfw' );
		$attrs_f = (string) tempnam( sys_get_temp_dir(), 'sgsat' );
		$terms   = array(
			'product_brand' => array(
				'object_types' => array( 'product' ),
				'terms'        => array( array( 'term_id' => 1 ), array( 'term_id' => 2 ), array( 'term_id' => 3 ) ),
			),
		);
		file_put_contents( $wrapper, '<?php $GLOBALS["sgs_qa_taxonomies"] = ' . var_export( $terms, true ) . '; require ' . var_export( $root . '/src/blocks/filter-search/render.php', true ) . ';' );
		file_put_contents( $attrs_f, json_encode( (object) $attrs, JSON_THROW_ON_ERROR ) );
		try {
			$out = (string) sgs_shell_exec(
				escapeshellarg( PHP_BINARY ) . ' ' . escapeshellarg( $root . '/scripts/qa/lib/render-css-harness.php' ) . ' --slug sgs/filter-search --attrs-file ' . escapeshellarg( $attrs_f )
				. ' --render-file ' . escapeshellarg( $wrapper ) . ' 2>&1'
			);
		} finally {
			@unlink( $wrapper ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
			@unlink( $attrs_f ); // phpcs:ignore WordPress.PHP.NoSilencedErrors.Discouraged -- temp file.
		}
		$decoded = json_decode( $out, true );
		$this->assertTrue( $decoded['ok'] ?? false, 'render.php failed: ' . ( $decoded['error'] ?? $out ) );
		return (string) $decoded['css'];
	}

	public function test_colours_print_on_their_parts_and_never_over_the_ticked_look(): void {
		$attrs = self::BASE;
		foreach ( self::SETTINGS as $i => $setting ) {
			$attrs[ $setting ] = sprintf( '#11%02d00', $i );
		}
		$css = $this->css( $attrs );

		$unticked = '__term-link:not([aria-pressed="true"])';
		$ticked   = '__term-link[aria-pressed="true"]';
		$this->assertMatchesRegularExpression( '/__input\{[^}]*background-color:#110000/', $css );
		$this->assertMatchesRegularExpression( '/__input:hover\{[^}]*#110100/', $css );
		$this->assertStringContainsString( $unticked . ' .sgs-filter-search__term-check{background-color:#110200;border-color:#110500}', $css );
		$this->assertStringContainsString( $unticked . ':hover .sgs-filter-search__term-check', $css );
		$this->assertStringContainsString( $ticked . ' .sgs-filter-search__term-check{background-color:#110400;border-color:#110700}', $css );
		$this->assertStringContainsString( $ticked . ' .sgs-filter-search__term-check::after{border-color:#110800}', $css );
		$this->assertStringContainsString( $ticked . ':hover .sgs-filter-search__term-check::after', $css );
		$this->assertStringContainsString( '.sgs-filter-search__term-count{color:#111000}', $css );
		$this->assertStringContainsString( '__term-link:hover .sgs-filter-search__term-count', $css );
		foreach ( array( '#110300', '#110600', '#110900', '#111100' ) as $hover ) {
			$this->assertStringContainsString( $hover, $css );
		}
	}

	public function test_empty_settings_print_what_no_settings_print(): void {
		// The instance class is a hash of the attributes, so it is masked before comparing.
		$mask = static function ( string $css ): string {
			return (string) preg_replace( '/sgs-fs-[0-9a-f]{8}/', 'sgs-fs-X', $css );
		};
		$base = $this->css( self::BASE );
		$this->assertStringContainsString( '#222222', $base, 'the block printed CSS, so the comparison is not vacuous' );
		$this->assertSame( $mask( $base ), $mask( $this->css( self::BASE + array_fill_keys( self::SETTINGS, '' ) ) ) );
	}
}
